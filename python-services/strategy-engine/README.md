# arthlogic-strategy-engine

Python 3.12 FastAPI service that schedules and executes trading strategies.

## Responsibilities
- Consumes market tick data from `market_ticks` Kafka topic
- Runs registered strategy logic on schedule or on tick events  
- Emits `strategy_signals` to Kafka → consumed by order-service
- Phase 1: skeleton only; strategy execution wired in Phase 6

## Ports

| Port | Purpose |
|------|---------|
| 4001 | HTTP (FastAPI / uvicorn) |

## Local development

```bash
# From this directory
uv sync
uv run uvicorn src.main:app --reload --port 4001

# Or from repo root
make up  # starts infra
```

## Tests

```bash
uv run pytest
```
