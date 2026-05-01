"""Base class all trading strategies must inherit from."""
from __future__ import annotations

import abc
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any
import structlog

logger = structlog.get_logger()


@dataclass
class Signal:
    strategy_id: str
    strategy_name: str
    user_id: str
    trading_symbol: str
    exchange: str
    side: str                  # BUY | SELL
    product: str               # CNC | MIS | NRML
    order_type: str            # MARKET | LIMIT | SL | SL-M
    quantity: int
    price_paise: int | None    # None for MARKET orders
    trigger_price_paise: int | None = None
    tag: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)
    generated_at: str = field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")


class StrategyBase(abc.ABC):
    """
    Abstract base for all Arthlogic strategies.
    Subclasses implement `generate_signals` which receives a snapshot
    of market data and user/deployment context.
    """

    name: str = "base"
    description: str = ""
    min_capital_paise: int = 0

    def __init__(self, deployment_id: str, user_id: str, params: dict[str, Any]):
        self.deployment_id = deployment_id
        self.user_id = user_id
        self.params = params
        self.log = structlog.get_logger().bind(
            strategy=self.name, deployment_id=deployment_id, user_id=user_id,
        )

    @abc.abstractmethod
    async def generate_signals(
        self,
        market_data: dict[str, Any],
        portfolio: dict[str, Any],
    ) -> list[Signal]:
        """Return a list of signals to act on. Empty list = no action."""
        ...

    @abc.abstractmethod
    def schedule_cron(self) -> str:
        """Return a cron expression for when this strategy should run."""
        ...
