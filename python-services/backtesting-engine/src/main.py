"""Backtesting Engine — Phase 7 implementation."""
import json
import time
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator, Any

import asyncpg
import boto3
import structlog
import uvicorn
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import Response
from pydantic import BaseModel
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from .logging_config import configure_logging
from .settings import get_settings
from .simulator import run_simulation, BacktestParams
import pandas as pd

log = structlog.get_logger(__name__)
_db_pool: asyncpg.Pool | None = None


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    global _db_pool
    settings = get_settings()
    configure_logging(settings.log_level)
    log.info("backtesting-engine starting", port=settings.port)

    dsn = f"postgresql://{settings.postgres_user}:{settings.postgres_password}@{settings.postgres_host}:{settings.postgres_port}/{settings.postgres_db}"
    _db_pool = await asyncpg.create_pool(dsn, min_size=2, max_size=5)

    yield

    if _db_pool:
        await _db_pool.close()
    log.info("backtesting-engine shut down")


app = FastAPI(title="Arthlogic Backtesting Engine", version="0.1.0", lifespan=lifespan)


# ─── Ops endpoints ────────────────────────────────────────────────────────────

@app.get("/healthz", tags=["ops"])
async def healthz() -> dict:
    settings = get_settings()
    return {"status": "ok", "service": "backtesting-engine", "version": settings.build_sha, "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}


@app.get("/readyz", tags=["ops"])
async def readyz() -> dict:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")
    await _db_pool.fetchval("SELECT 1")
    return {"status": "ok", "service": "backtesting-engine", "checks": {"db": "ok"}}


@app.get("/metrics", tags=["ops"])
async def metrics() -> Response:
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ─── Backtest endpoints ───────────────────────────────────────────────────────

class BacktestRequest(BaseModel):
    strategy_name: str
    user_id: str
    start_date: str
    end_date: str
    initial_capital_rupees: float
    params: dict[str, Any] = {}
    slippage_bps: int = 5
    commission_bps: int = 3


class BacktestJobResponse(BaseModel):
    job_id: str
    status: str


@app.post("/backtests", tags=["backtests"], response_model=BacktestJobResponse)
async def submit_backtest(req: BacktestRequest, background_tasks: BackgroundTasks) -> BacktestJobResponse:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")

    job_id = str(uuid.uuid4())
    await _db_pool.execute(
        """INSERT INTO backtest_jobs (id, user_id, strategy_name, status, request_json)
           VALUES ($1, $2, $3, 'PENDING', $4)""",
        job_id, req.user_id, req.strategy_name, json.dumps(req.model_dump()),
    )

    background_tasks.add_task(run_backtest_job, job_id, req)
    log.info("Backtest job submitted", job_id=job_id, strategy=req.strategy_name)
    return BacktestJobResponse(job_id=job_id, status="PENDING")


@app.get("/backtests/{job_id}", tags=["backtests"])
async def get_backtest(job_id: str) -> dict:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")
    row = await _db_pool.fetchrow(
        "SELECT id, user_id, strategy_name, status, result_s3_key, error, created_at FROM backtest_jobs WHERE id = $1",
        job_id,
    )
    if not row:
        raise HTTPException(404, "Job not found")
    return dict(row)


@app.get("/backtests", tags=["backtests"])
async def list_backtests(user_id: str | None = None) -> dict:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")
    if user_id:
        rows = await _db_pool.fetch(
            "SELECT id, strategy_name, status, created_at FROM backtest_jobs WHERE user_id = $1 ORDER BY created_at DESC",
            user_id,
        )
    else:
        rows = await _db_pool.fetch(
            "SELECT id, user_id, strategy_name, status, created_at FROM backtest_jobs ORDER BY created_at DESC LIMIT 100"
        )
    return {"jobs": [dict(r) for r in rows]}


# ─── Background job runner ────────────────────────────────────────────────────

async def run_backtest_job(job_id: str, req: BacktestRequest) -> None:
    if not _db_pool:
        return
    settings = get_settings()

    await _db_pool.execute("UPDATE backtest_jobs SET status = 'RUNNING' WHERE id = $1", job_id)

    try:
        # Fetch historical price data from DB
        rows = await _db_pool.fetch(
            """SELECT date, symbol, close_paise FROM historical_prices
               WHERE date BETWEEN $1 AND $2 ORDER BY date""",
            req.start_date, req.end_date,
        )
        price_data = pd.DataFrame([dict(r) for r in rows], columns=["date", "symbol", "close_paise"])

        # Generate strategy signals (simplified: use momentum signals from price data)
        signals = generate_simple_signals(price_data, req)

        bt_params = BacktestParams(
            initial_capital_paise=int(req.initial_capital_rupees * 100),
            start_date=req.start_date,
            end_date=req.end_date,
            slippage_bps=req.slippage_bps,
            commission_bps=req.commission_bps,
        )

        result = run_simulation(signals, price_data, bt_params, job_id)

        # Upload report to S3/MinIO
        report = {
            "jobId": job_id, "strategyName": req.strategy_name,
            "params": req.model_dump(), "metrics": result.metrics,
            "tradeCount": len(result.trades), "equityCurve": result.equity_curve[-100:],
            "trades": result.trades[:100],
        }
        s3_key = f"backtests/{job_id}/report.json"
        await upload_to_s3(settings, s3_key, report)

        await _db_pool.execute(
            "UPDATE backtest_jobs SET status = 'COMPLETED', result_s3_key = $1, result_metrics = $2 WHERE id = $3",
            s3_key, json.dumps(result.metrics), job_id,
        )
        log.info("Backtest completed", job_id=job_id, metrics=result.metrics)

    except Exception as exc:
        log.exception("Backtest failed", job_id=job_id, error=str(exc))
        await _db_pool.execute(
            "UPDATE backtest_jobs SET status = 'FAILED', error = $1 WHERE id = $2",
            str(exc), job_id,
        )


def generate_simple_signals(price_data: pd.DataFrame, req: BacktestRequest) -> pd.DataFrame:
    """Generate momentum signals from price data."""
    signals = []
    if price_data.empty:
        return pd.DataFrame(columns=["date", "symbol", "side", "quantity", "price_paise"])

    pivot = price_data.pivot_table(index="date", columns="symbol", values="close_paise")
    dates = sorted(pivot.index.tolist())

    for i, date in enumerate(dates[20:], start=20):
        for sym in pivot.columns:
            history = pivot[sym].iloc[i-20:i].dropna().tolist()
            if len(history) >= 20 and history[-1] > 0:
                sma = sum(history) / len(history)
                momentum = history[-1] / sma - 1
                if momentum > 0.02:  # 2% above SMA
                    signals.append({"date": date, "symbol": sym, "side": "BUY", "quantity": 10, "price_paise": int(history[-1])})
                elif momentum < -0.02:
                    signals.append({"date": date, "symbol": sym, "side": "SELL", "quantity": 10, "price_paise": int(history[-1])})

    return pd.DataFrame(signals) if signals else pd.DataFrame(columns=["date", "symbol", "side", "quantity", "price_paise"])


async def upload_to_s3(settings: Any, key: str, data: dict) -> None:
    s3 = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
    )
    s3.put_object(
        Bucket=settings.s3_bucket_reports,
        Key=key,
        Body=json.dumps(data),
        ContentType="application/json",
    )


if __name__ == "__main__":
    settings = get_settings()
    uvicorn.run("src.main:app", host=settings.host, port=settings.port, reload=False, log_config=None)
