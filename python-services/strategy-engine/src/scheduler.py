"""APScheduler cron scheduler — runs active strategy deployments."""
from __future__ import annotations

import asyncio
import json
from typing import Any
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
import asyncpg
import structlog

from .strategies import REGISTRY, StrategyBase
from .kafka.producer import publish_signal, publish_order_intent, flush
from .settings import Settings

logger = structlog.get_logger()


class StrategyScheduler:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.scheduler = AsyncIOScheduler()
        self._pool: asyncpg.Pool | None = None

    async def start(self, pool: asyncpg.Pool) -> None:
        self._pool = pool
        await self._load_deployments()
        self.scheduler.start()
        logger.info("Strategy scheduler started")

    async def stop(self) -> None:
        self.scheduler.shutdown(wait=False)

    async def _load_deployments(self) -> None:
        """Load active strategy deployments from DB and schedule them."""
        if not self._pool:
            return
        rows = await self._pool.fetch(
            """SELECT id, user_id, strategy_name, params
               FROM strategy_deployments
               WHERE status = 'ACTIVE'"""
        )
        for row in rows:
            await self._schedule_deployment(
                str(row["id"]), str(row["user_id"]),
                row["strategy_name"],
                json.loads(row["params"] or "{}"),
            )

    async def _schedule_deployment(
        self, deployment_id: str, user_id: str, strategy_name: str, params: dict[str, Any],
    ) -> None:
        strategy_cls = REGISTRY.get(strategy_name)
        if not strategy_cls:
            logger.warning("Unknown strategy", strategy_name=strategy_name)
            return

        strategy = strategy_cls(deployment_id, user_id, params)
        cron_expr = strategy.schedule_cron()

        async def run_strategy() -> None:
            try:
                market_data: dict[str, Any] = {}   # TODO: fetch from market data service
                portfolio: dict[str, Any] = {}     # TODO: fetch from portfolio service
                signals = await strategy.generate_signals(market_data, portfolio)
                for signal in signals:
                    signal_dict = {
                        "strategyId": signal.strategy_id,
                        "strategyName": signal.strategy_name,
                        "userId": signal.user_id,
                        "tradingSymbol": signal.trading_symbol,
                        "exchange": signal.exchange,
                        "side": signal.side,
                        "product": signal.product,
                        "orderType": signal.order_type,
                        "quantity": signal.quantity,
                        "pricePaise": signal.price_paise,
                        "triggerPricePaise": signal.trigger_price_paise,
                        "tag": signal.tag,
                        "generatedAt": signal.generated_at,
                    }
                    publish_signal(self.settings, signal_dict)
                    publish_order_intent(self.settings, {**signal_dict, "idempotencyKey": f"{deployment_id}_{signal.generated_at}_{signal.trading_symbol}"})
                flush(self.settings)
                logger.info("Strategy run complete", deployment_id=deployment_id, signals=len(signals))
            except Exception as exc:
                logger.exception("Strategy run failed", deployment_id=deployment_id, error=str(exc))

        parts = cron_expr.split()
        if len(parts) == 5:
            trigger = CronTrigger(
                minute=parts[0], hour=parts[1], day=parts[2],
                month=parts[3], day_of_week=parts[4],
            )
            self.scheduler.add_job(run_strategy, trigger, id=deployment_id, replace_existing=True)
            logger.info("Scheduled strategy", deployment_id=deployment_id, cron=cron_expr)
