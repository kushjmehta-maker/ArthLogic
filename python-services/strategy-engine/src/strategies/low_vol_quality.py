"""
Low-Volatility Quality Strategy
- Universe: Nifty200 constituents
- Signal: Low realized volatility (30-day) + high ROE filter
- Rebalance: Monthly (first trading day)
- Product: CNC (delivery)
"""
from __future__ import annotations

from typing import Any
from .base import Signal, StrategyBase

class LowVolQuality(StrategyBase):
    name = "low_vol_quality"
    description = "Monthly low-volatility quality rebalance on Nifty200 universe"
    min_capital_paise = 1_000_000_00  # ₹10,00,000

    def schedule_cron(self) -> str:
        return "15 9 1 * *"  # 9:15 AM IST on the 1st of each month

    async def generate_signals(
        self,
        market_data: dict[str, Any],
        portfolio: dict[str, Any],
    ) -> list[Signal]:
        import math
        top_n = self.params.get("top_n", 20)
        symbols = market_data.get("nifty200_symbols", [])
        prices = market_data.get("daily_prices", {})
        fundamentals = market_data.get("fundamentals", {})  # {symbol: {roe: float}}

        scores: dict[str, float] = {}
        for sym in symbols:
            history = prices.get(sym, [])
            if len(history) < 30:
                continue
            returns = [(history[i] - history[i-1]) / history[i-1] for i in range(1, len(history[-31:]))]
            vol = math.sqrt(sum(r**2 for r in returns) / len(returns)) if returns else 1.0
            roe = fundamentals.get(sym, {}).get("roe", 0)
            if vol > 0 and roe > 0:
                scores[sym] = roe / vol  # quality-adjusted return

        if not scores:
            return []

        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_n]
        target_symbols = {sym for sym, _ in ranked}
        current_holdings = set(portfolio.get("holdings", {}).keys())

        signals: list[Signal] = []
        for sym in current_holdings - target_symbols:
            qty = portfolio["holdings"].get(sym, {}).get("quantity", 0)
            if qty > 0:
                signals.append(Signal(
                    strategy_id=self.deployment_id, strategy_name=self.name,
                    user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                    side="SELL", product="CNC", order_type="MARKET",
                    quantity=qty, price_paise=None, tag=f"lvq_exit",
                ))

        available_paise = portfolio.get("available_margin_paise", 0)
        new_entries = target_symbols - current_holdings
        if available_paise > 0 and new_entries:
            alloc = available_paise // len(new_entries)
            for sym in new_entries:
                last_price = (prices.get(sym) or [])[-1] if prices.get(sym) else None
                if last_price and last_price > 0:
                    qty = int(alloc // int(last_price * 100))
                    if qty > 0:
                        signals.append(Signal(
                            strategy_id=self.deployment_id, strategy_name=self.name,
                            user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                            side="BUY", product="CNC", order_type="MARKET",
                            quantity=qty, price_paise=None, tag=f"lvq_entry",
                        ))
        return signals
