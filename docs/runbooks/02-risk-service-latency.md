# Runbook: Risk Service Latency

**Severity:** Warning → Critical  
**Alert:** `RiskServiceP99High` — p99 >50ms  
**SLO:** Risk evaluation p99 <50ms (required for order flow SLA)

---

## Impact
Order submission latency directly degrades when risk evaluation is slow. Orders will still succeed but with higher end-to-end latency. If risk-service becomes completely unresponsive, order-service fails closed (all orders BLOCKED).

---

## Diagnosis

### 1. Check current p99
```promql
histogram_quantile(0.99, rate(http_request_duration_seconds_bucket{service="risk-service"}[5m])) * 1000
```

### 2. Identify slow rules
```bash
kubectl -n arthlogic-prod logs -l app=risk-service --tail=200 | \
  grep '"duration_ms"' | awk -F'"duration_ms":' '{print $2}' | sort -rn | head -20
```

### 3. Check Redis cache hit rate
```bash
kubectl -n arthlogic-prod exec -it deploy/risk-service -- \
  redis-cli -u $REDIS_URL info stats | grep -E "keyspace_hits|keyspace_misses"
```
**Expected:** >90% hit rate for risk limits cache (5-min TTL)

### 4. Check async rule count (DB queries)
The async rules (pending orders, daily P&L, margin) each require a DB query.
Check for slow queries:
```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements
WHERE query ILIKE '%orders%' OR query ILIKE '%daily_pnl%'
ORDER BY mean_exec_time DESC
LIMIT 10;
```

---

## Remediation

### Redis cache cold (after restart)
```bash
# Force cache warm-up by hitting a test evaluation
kubectl -n arthlogic-prod exec -it deploy/risk-service -- \
  curl -s -X POST http://localhost:3005/internal/cache-warmup
```

### Missing indexes on hot queries
```sql
-- Ensure indexes exist for risk evaluation queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_user_status_idx
  ON orders (user_id, status) WHERE status IN ('OPEN', 'PARTIAL_FILL', 'SUBMITTED');

CREATE INDEX CONCURRENTLY IF NOT EXISTS daily_pnl_user_date_idx
  ON daily_pnl_cache (user_id, date);
```

### Horizontal scaling
```bash
kubectl -n arthlogic-prod scale deploy/risk-service --replicas=5
```

### Kill switch as last resort
If risk service cannot be stabilized and orders are being accepted unsafely:
```bash
# Trigger global kill switch via admin console
# (requires 4-eyes: two admin UUIDs)
```
