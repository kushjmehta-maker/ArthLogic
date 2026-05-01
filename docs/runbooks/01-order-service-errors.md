# Runbook: Order Service Errors

**Severity:** Critical  
**Team:** Platform Engineering  
**Service:** order-service (port 3004)

---

## Symptoms
- Alert: `OrderServiceHighErrorRate` — HTTP 5xx rate >1% for 2m
- Orders stuck in `PENDING` or `VALIDATION` state
- Risk service rejecting all orders unexpectedly

---

## Diagnosis

### 1. Check service health
```bash
kubectl -n arthlogic-prod get pods -l app=order-service
kubectl -n arthlogic-prod logs -l app=order-service --tail=100 | grep -i error
```

### 2. Check error rate by endpoint
```promql
sum by (path, status) (rate(http_requests_total{service="order-service",status=~"5.."}[5m]))
```

### 3. Check database connectivity
```bash
kubectl -n arthlogic-prod exec -it deploy/order-service -- node -e "
  const pg = require('pg');
  const p = new pg.Pool({connectionString: process.env.DATABASE_URL});
  p.query('SELECT 1').then(() => console.log('DB OK')).catch(console.error);
"
```

### 4. Check risk-service reachability from order-service
```bash
kubectl -n arthlogic-prod exec -it deploy/order-service -- \
  wget -qO- http://risk-service:3005/healthz
```

### 5. Check for stuck orders in DB
```sql
SELECT id, status, created_at, idempotency_key
FROM orders
WHERE status IN ('PENDING', 'VALIDATION')
  AND created_at < NOW() - INTERVAL '5 minutes'
ORDER BY created_at;
```

---

## Remediation

### Risk service unreachable (fail-closed)
All orders will be BLOCKED while risk-service is down. Fix risk-service first:
```bash
kubectl -n arthlogic-prod rollout restart deploy/risk-service
```

### Database connection exhaustion
```bash
# Check pool waiting count
kubectl -n arthlogic-prod exec -it deploy/order-service -- \
  curl -s http://localhost:3004/metrics | grep pg_pool

# Restart pod to reset pool
kubectl -n arthlogic-prod rollout restart deploy/order-service
```

### Broker API errors (5xx from Zerodha)
- Check Zerodha status page
- If Kite API is down, orders will return to `UNKNOWN_AT_BROKER` state
- Reconciliation runs hourly via webhook; no manual action needed unless >30 min outage
- For extended outage: pause all ACTIVE strategy deployments via admin console

---

## Escalation
- 5 min: Platform on-call
- 15 min: Notify affected users via notification-service
- 30 min: Escalate to CTO if trading halt needed
