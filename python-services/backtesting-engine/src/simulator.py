"""
Vectorized backtest simulator.
Uses pandas DataFrames for performance; all monetary values in paise (int).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
import math
import numpy as np
import pandas as pd


@dataclass
class BacktestParams:
    initial_capital_paise: int
    start_date: str       # YYYY-MM-DD
    end_date: str
    slippage_bps: int = 5        # basis points
    commission_bps: int = 3      # 0.03% Zerodha equity
    stt_bps: int = 10            # 0.1% on sell side (equity delivery)
    sebi_bps: float = 0.0001     # SEBI charges per lakh
    gst_rate: float = 0.18       # 18% GST on brokerage
    product: str = "CNC"


@dataclass
class BacktestResult:
    job_id: str
    params: BacktestParams
    trades: list[dict[str, Any]] = field(default_factory=list)
    equity_curve: list[float] = field(default_factory=list)  # daily portfolio value in paise
    metrics: dict[str, float] = field(default_factory=dict)


def apply_slippage(price_paise: int, side: str, slippage_bps: int) -> int:
    """Adjust price for market impact."""
    factor = slippage_bps / 10000
    if side == "BUY":
        return int(price_paise * (1 + factor))
    return int(price_paise * (1 - factor))


def compute_transaction_costs(
    price_paise: int, quantity: int, side: str, params: BacktestParams,
) -> int:
    """Return total transaction cost in paise (brokerage + STT + SEBI charges + GST)."""
    value_paise = price_paise * quantity
    brokerage = int(value_paise * params.commission_bps / 10000)
    stt = int(value_paise * params.stt_bps / 10000) if side == "SELL" else 0
    sebi = int(value_paise * params.sebi_bps / 10000)
    gst_on_brokerage = int(brokerage * params.gst_rate)
    return brokerage + stt + sebi + gst_on_brokerage


def run_simulation(
    signals: pd.DataFrame,       # columns: date, symbol, side, quantity, price_paise
    price_data: pd.DataFrame,    # columns: date, symbol, close_paise
    params: BacktestParams,
    job_id: str,
) -> BacktestResult:
    """
    Run vectorized backtest simulation.
    signals: sorted by date ascending
    price_data: multi-index [date, symbol]
    """
    result = BacktestResult(job_id=job_id, params=params)

    capital = float(params.initial_capital_paise)
    positions: dict[str, int] = {}         # symbol → quantity
    trades: list[dict] = []
    daily_values: list[float] = []

    price_pivot = price_data.pivot_table(index="date", columns="symbol", values="close_paise")
    all_dates = sorted(price_pivot.index.tolist())

    for date in all_dates:
        day_signals = signals[signals["date"] == date]
        for _, sig in day_signals.iterrows():
            sym = sig["symbol"]
            side = sig["side"]
            qty = int(sig["quantity"])
            raw_price = int(sig["price_paise"])
            exec_price = apply_slippage(raw_price, side, params.slippage_bps)
            costs = compute_transaction_costs(exec_price, qty, side, params)

            if side == "BUY":
                total_cost = exec_price * qty + costs
                if capital >= total_cost:
                    capital -= total_cost
                    positions[sym] = positions.get(sym, 0) + qty
                    trades.append({
                        "date": date, "symbol": sym, "side": "BUY", "qty": qty,
                        "exec_price_paise": exec_price, "costs_paise": costs,
                    })
            elif side == "SELL":
                pos = positions.get(sym, 0)
                sell_qty = min(qty, pos)
                if sell_qty > 0:
                    proceeds = exec_price * sell_qty - costs
                    capital += proceeds
                    positions[sym] = pos - sell_qty
                    trades.append({
                        "date": date, "symbol": sym, "side": "SELL", "qty": sell_qty,
                        "exec_price_paise": exec_price, "costs_paise": costs,
                    })

        # Mark portfolio to market
        portfolio_value = capital
        for sym, qty in positions.items():
            if qty > 0 and sym in price_pivot.columns:
                price = price_pivot.loc[date, sym] if date in price_pivot.index else 0
                portfolio_value += float(price) * qty
        daily_values.append(portfolio_value)

    result.trades = trades
    result.equity_curve = daily_values
    result.metrics = compute_metrics(daily_values, params.initial_capital_paise)
    return result


def compute_metrics(equity_curve: list[float], initial_capital_paise: int) -> dict[str, float]:
    """Compute Sharpe, Sortino, CAGR, max drawdown, and other metrics."""
    if len(equity_curve) < 2:
        return {}

    values = np.array(equity_curve, dtype=float)
    returns = np.diff(values) / values[:-1]

    # CAGR
    n_years = len(equity_curve) / 252
    final_value = values[-1]
    cagr = (final_value / initial_capital_paise) ** (1 / n_years) - 1 if n_years > 0 else 0

    # Sharpe (annualized, risk-free = 6.5% in India)
    rf_daily = 0.065 / 252
    excess_returns = returns - rf_daily
    sharpe = (np.mean(excess_returns) / np.std(excess_returns) * math.sqrt(252)
              if np.std(excess_returns) > 0 else 0)

    # Sortino
    downside = excess_returns[excess_returns < 0]
    downside_std = np.std(downside) if len(downside) > 0 else 1e-10
    sortino = (np.mean(excess_returns) / downside_std * math.sqrt(252)
               if downside_std > 0 else 0)

    # Max drawdown
    peak = np.maximum.accumulate(values)
    drawdown = (values - peak) / peak
    max_drawdown = float(np.min(drawdown))

    # Volatility (annualized)
    volatility = float(np.std(returns) * math.sqrt(252))

    return {
        "cagr": round(float(cagr), 4),
        "sharpe": round(float(sharpe), 4),
        "sortino": round(float(sortino), 4),
        "max_drawdown": round(float(max_drawdown), 4),
        "volatility": round(float(volatility), 4),
        "total_return": round((final_value / initial_capital_paise - 1), 4),
        "final_value_paise": int(final_value),
    }
