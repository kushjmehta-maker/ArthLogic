"""
Bollinger Band Intraday Mean-Reversion Strategy
- Universe: Nifty50 liquid stocks
- Signal: Price below lower band → BUY; above upper band → SELL
- Timeframe: 5-minute candles
- Product: MIS (intraday)
- Exit: Square off all positions at 15:15 IST
"""
from __future__ import annotations

from typing import Any
from .base import Signal, StrategyBase

BAND_PERIOD = 20
BAND_STD = 2.0

class BollingerIntraday(StrategyBase):
    name = "bollinger_intraday"
    description = "Intraday mean-reversion using Bollinger Bands on 5-min candles"
    min_capital_paise = 200_000_00  # ₹2,00,000

    def schedule_cron(self) -> str:
        return "*/5 9-15 * * MON-FRI"  # every 5 min during market hours on weekdays

    async def generate_signals(
        self,
        market_data: dict[str, Any],
        portfolio: dict[str, Any],
    ) -> list[Signal]:
        import math

        # Square off at 15:15 IST
        from datetime import datetime, timezone, timedelta
        ist = datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)
        if ist.hour == 15 and ist.minute >= 15:
            signals: list[Signal] = []
            for sym, pos in portfolio.get("positions", {}).items():
                qty = pos.get("quantity", 0)
                if qty != 0:
                    signals.append(Signal(
                        strategy_id=self.deployment_id, strategy_name=self.name,
                        user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                        side="SELL" if qty > 0 else "BUY",
                        product="MIS", order_type="MARKET",
                        quantity=abs(qty), price_paise=None, tag="bollinger_squareoff",
                    ))
            return signals

        ticks = market_data.get("ticks_5min", {})  # {symbol: [ohlcv]}
        current_positions = portfolio.get("positions", {})
        signals = []

        for sym, candles in ticks.items():
            if len(candles) < BAND_PERIOD:
                continue
            closes = [c["close"] for c in candles[-BAND_PERIOD:]]
            sma = sum(closes) / len(closes)
            variance = sum((c - sma) ** 2 for c in closes) / len(closes)
            std = math.sqrt(variance)
            upper = sma + BAND_STD * std
            lower = sma - BAND_STD * std
            current_price = closes[-1]
            current_qty = current_positions.get(sym, {}).get("quantity", 0)

            if current_price < lower and current_qty == 0:
                # Mean-reversion BUY
                capital = self.params.get("per_stock_capital_paise", 50_000_00)
                qty = int(capital // int(current_price * 100)) if current_price > 0 else 0
                if qty > 0:
                    signals.append(Signal(
                        strategy_id=self.deployment_id, strategy_name=self.name,
                        user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                        side="BUY", product="MIS", order_type="LIMIT",
                        quantity=qty, price_paise=int(current_price * 100),
                        tag="bollinger_buy",
                    ))
            elif current_price > upper and current_qty > 0:
                # Exit long
                signals.append(Signal(
                    strategy_id=self.deployment_id, strategy_name=self.name,
                    user_id=self.user_id, trading_symbol=sym, exchange="NSE",
                    side="SELL", product="MIS", order_type="MARKET",
                    quantity=current_qty, price_paise=None, tag="bollinger_sell",
                ))

        return signals
