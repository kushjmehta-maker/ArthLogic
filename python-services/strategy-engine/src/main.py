"""Strategy Engine — Phase 6 implementation."""
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator, Any

import asyncpg
import structlog
import uvicorn
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.responses import Response
from pydantic import BaseModel
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from .logging_config import configure_logging
from .settings import get_settings, Settings
from .scheduler import StrategyScheduler
from .strategies import REGISTRY

log = structlog.get_logger(__name__)
_db_pool: asyncpg.Pool | None = None
_scheduler: StrategyScheduler | None = None


async def get_db_pool(settings: Settings) -> asyncpg.Pool:
    global _db_pool
    if _db_pool is None:
        dsn = f"postgresql://{settings.postgres_user}:{settings.postgres_password}@{settings.postgres_host}:{settings.postgres_port}/{settings.postgres_db}"
        _db_pool = await asyncpg.create_pool(dsn, min_size=2, max_size=10)
    return _db_pool


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    global _scheduler
    settings = get_settings()
    configure_logging(settings.log_level)
    log.info("strategy-engine starting", port=settings.port)

    pool = await get_db_pool(settings)
    _scheduler = StrategyScheduler(settings)
    await _scheduler.start(pool)

    yield

    if _scheduler:
        await _scheduler.stop()
    if _db_pool:
        await _db_pool.close()
    log.info("strategy-engine shut down")


app = FastAPI(title="Arthlogic Strategy Engine", version="0.1.0", lifespan=lifespan)


# ─── Ops endpoints ────────────────────────────────────────────────────────────

@app.get("/healthz", tags=["ops"])
async def healthz() -> dict:
    settings = get_settings()
    return {"status": "ok", "service": "strategy-engine", "version": settings.build_sha, "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}


@app.get("/readyz", tags=["ops"])
async def readyz() -> dict:
    if _db_pool is None:
        raise HTTPException(503, "DB not ready")
    async with _db_pool.acquire() as conn:
        await conn.fetchval("SELECT 1")
    return {"status": "ok", "service": "strategy-engine", "checks": {"db": "ok", "scheduler": "ok"}}


@app.get("/metrics", tags=["ops"])
async def metrics() -> Response:
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ─── Strategy management endpoints ───────────────────────────────────────────

class DeployRequest(BaseModel):
    user_id: str
    strategy_name: str
    params: dict[str, Any] = {}


class DeployResponse(BaseModel):
    deployment_id: str
    status: str


@app.get("/strategies", tags=["strategies"])
async def list_strategies() -> dict:
    """List all available strategy templates."""
    return {
        "strategies": [
            {"name": name, "description": cls.description, "minCapitalPaise": cls.min_capital_paise}
            for name, cls in REGISTRY.items()
        ]
    }


@app.post("/strategies/deployments", tags=["strategies"], response_model=DeployResponse)
async def deploy_strategy(req: DeployRequest, x_user_id: str = Header(None)) -> DeployResponse:
    if req.strategy_name not in REGISTRY:
        raise HTTPException(400, f"Unknown strategy: {req.strategy_name}")
    if not _db_pool:
        raise HTTPException(503, "DB not ready")

    import json
    row = await _db_pool.fetchrow(
        """INSERT INTO strategy_deployments (user_id, strategy_name, params, status)
           VALUES ($1, $2, $3, 'ACTIVE')
           RETURNING id""",
        req.user_id, req.strategy_name, json.dumps(req.params),
    )
    deployment_id = str(row["id"])

    # Schedule immediately
    if _scheduler:
        await _scheduler._schedule_deployment(deployment_id, req.user_id, req.strategy_name, req.params)

    log.info("Strategy deployed", deployment_id=deployment_id, strategy=req.strategy_name)
    return DeployResponse(deployment_id=deployment_id, status="ACTIVE")


@app.delete("/strategies/deployments/{deployment_id}", tags=["strategies"])
async def pause_deployment(deployment_id: str) -> dict:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")
    await _db_pool.execute(
        "UPDATE strategy_deployments SET status = 'PAUSED' WHERE id = $1",
        deployment_id,
    )
    if _scheduler:
        _scheduler.scheduler.remove_job(deployment_id)
    return {"message": "Deployment paused", "deploymentId": deployment_id}


@app.get("/strategies/deployments", tags=["strategies"])
async def list_deployments(user_id: str | None = None) -> dict:
    if not _db_pool:
        raise HTTPException(503, "DB not ready")
    if user_id:
        rows = await _db_pool.fetch(
            "SELECT id, user_id, strategy_name, status, created_at FROM strategy_deployments WHERE user_id = $1",
            user_id,
        )
    else:
        rows = await _db_pool.fetch(
            "SELECT id, user_id, strategy_name, status, created_at FROM strategy_deployments",
        )
    return {"deployments": [dict(r) for r in rows]}


if __name__ == "__main__":
    settings = get_settings()
    uvicorn.run("src.main:app", host=settings.host, port=settings.port, reload=False, log_config=None)
