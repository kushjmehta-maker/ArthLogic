# Runbook: Database Connection Pool Exhaustion

**Alert:** `DatabasePoolExhausted` — pg_pool_waiting >5  
**Severity:** Critical

---

## Symptoms
- Requests timing out with "connection pool exhausted"
- `pg_pool_waiting` metric >5 sustained
- Services returning 503 or 500 errors

---

## Diagnosis

### 1. Check pool metrics per service
```bash
for svc in auth-service user-service order-service risk-service; do
  echo "=== $svc ==="
  kubectl -n arthlogic-prod exec -it deploy/$svc -- \
    curl -s http://localhost:$PORT/metrics | grep pg_pool
done
```

### 2. Check active connections on RDS
```sql
SELECT datname, count(*), max(query_start), state
FROM pg_stat_activity
GROUP BY datname, state
ORDER BY count DESC;
```

### 3. Identify long-running queries holding connections
```sql
SELECT pid, now() - query_start AS duration, state, query
FROM pg_stat_activity
WHERE state != 'idle' AND now() - query_start > '30 seconds'::interval
ORDER BY duration DESC;
```

---

## Remediation

### Kill long-running queries
```sql
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE now() - query_start > '2 minutes'::interval
  AND state != 'idle'
  AND pid != pg_backend_pid();
```

### Reduce pool max size temporarily
Update the service's environment variable and roll:
```bash
kubectl -n arthlogic-prod set env deploy/order-service POSTGRES_POOL_MAX=5
```

### Scale down non-critical services
```bash
# Reduce replicas on lower-priority services to free connections
kubectl -n arthlogic-prod scale deploy/notification-service --replicas=1
kubectl -n arthlogic-prod scale deploy/billing-service --replicas=1
```

### Enable PgBouncer if not already active
The prod RDS instance should have PgBouncer in transaction pooling mode.
Check: `psql $DATABASE_URL -c "SHOW pools;"` via PgBouncer port.

---

## Post-incident
- Review POSTGRES_POOL_MAX settings per service (total must be <RDS max_connections - 10)
- Add PgBouncer if total pool size across all pods exceeds 80% of RDS limit
- RDS default max_connections for db.t3.medium ≈ 170
