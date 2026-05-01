"""
Nifty50 Momentum Rotation Strategy
- Universe: Nifty50 constituents
- Signal: Top-N stocks by 20-day momentum (price / 20-day SMA - 1)
- Rebalance: Weekly (Monday pre-market)
- Product: CNC (delivery)
"""
from __future__ import annotations

from typing import Any
import structlog
from .base import Signal, StrategyBase

logger = structlog.get_logger()

DEFAULT_TOP_N = 10
LOOKBACK_DAYS = 20


class Nifty50MomentumRotation(StrategyBase):
    name = "nifty50_momentum_rotation"
    description = "Weekly momentum rotation across Nifty50 constituents using 20-day momentum"
    min_capital_paise = 500_000_00  # ₹5,00,000

    def schedule_cron(self) -> str:
        return "15 9 * * MON"  # 9:15 AM IST every Monday

    async def generate_signals(
        self,
        market_data: dict[str, Any],
        portfolio: dict[str, Any],
    ) -> list[Signal]:
        top_n = self.params.get("top_n", DEFAULT_TOP_N)
        symbols = market_data.get("nifty50_symbols", [])
        prices = market_data.get("daily_prices", {})  # {symbol: [price_history]}

        # Compute 20-day momentum for each symbol
        momentum: dict[str, float] = {}
        for sym in symbols:
            history = prices.get(sym, [])
            if len(history) >= LOOKBACK_DAYS:
                sma = sum(history[-LOOKBACK_DAYS:]) / LOOKBACK_DAYS
                momentum[sym] = (history[-1] / sma - 1) if sma > 0 else 0.0

        if not momentum:
            self.log.warning("No momentum data available")
            return []

        # Top-N by momentum
        ranked = sorted(momentum.items(), key=lambda x: x[1], reverse=True)
        target_symbols = {sym for sym, _ in ranked[:top_n] if _ > 0}

        current_holdings = set(portfolio.get("holdings", {}).keys())
        signals: list[Signal] = []

        # Sell holdings not in target
        for sym in current_holdings - target_symbols:
            qty = portfolio["holdings"].get(sym, {}).get("quantity", 0)
            if qty > 0:
                signals.append(Signal(
                    strategy_id=self.deployment_id, strategy_name=self.name,
                    user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                    side="SELL", product="CNC", order_type="MARKET",
                    quantity=qty, price_paise=None,
                    tag=f"momentum_exit_{sym}",
                ))

        # Buy new entries
        available_paise = portfolio.get("available_margin_paise", 0)
        if available_paise > 0 and target_symbols - current_holdings:
            allocation_per_stock = available_paise // len(target_symbols - current_holdings)
            for sym in target_symbols - current_holdings:
                last_price = (prices.get(sym) or [])[-1] if prices.get(sym) else None
                if last_price and last_price > 0:
                    last_price_paise = int(last_price * 100)
                    qty = int(allocation_per_stock // last_price_paise)
                    if qty > 0:
                        signals.append(Signal(
                            strategy_id=self.deployment_id, strategy_name=self.name,
                            user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                            side="BUY", product="CNC", order_type="MARKET",
                            quantity=qty, price_paise=None,
                            tag=f"momentum_entry_{sym}",
                        ))

        self.log.info("Signals generated", count=len(signals), target=list(target_symbols))
        return signals
