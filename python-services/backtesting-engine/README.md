# arthlogic-backtesting-engine

Python 3.12 FastAPI service for running historical strategy simulations.

## Responsibilities
- Receives backtest job requests
- Runs simulations against historical OHLC data
- Computes metrics: Sharpe ratio, max drawdown, CAGR, win rate
- Stores PDF/JSON reports to S3 (MinIO locally)

## Ports

| Port | Purpose |
|------|---------|
| 4002 | HTTP (FastAPI / uvicorn) |

## Local development

```bash
uv sync
uv run uvicorn src.main:app --reload --port 4002
```

## Tests

```bash
uv run pytest
```
