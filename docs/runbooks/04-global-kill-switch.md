# Runbook: Global Kill Switch

**Alert:** `GlobalKillSwitchActive`  
**Severity:** Critical (informational — kill switch may be intentional)

---

## When to trigger the kill switch

- SEBI/exchange circuit breakers triggered
- Suspected algo runaway (orders being placed at abnormal frequency/size)
- Broker API returning corrupt data (stale prices, wrong fills)
- Platform-wide risk system failure
- Security incident (potential credential compromise)

---

## Trigger procedure (4-eyes required)

1. **Admin A** logs into admin console → Risk & Kill Switch
2. Admin A fills reason and enters **Admin B's UUID** in the "Confirmed by" field
3. **Admin B** confirms the action out-of-band (phone/Slack)
4. Admin A clicks **HALT all trading**
5. Verify: `arthlogic_kill_switch_global` metric becomes 1

```bash
# Verify kill switch is active
kubectl -n arthlogic-prod exec -it deploy/risk-service -- \
  redis-cli -u $REDIS_URL GET "kill_switch:global"
# Expected: "1"
```

---

## Effect
- All calls to `/internal/risk/evaluate` return `{ result: "BLOCK", reason: "GLOBAL_KILL_SWITCH" }`
- order-service rejects all order submissions with HTTP 422
- Strategy engine: `generate_signals()` still runs but orders are not submitted
- Existing OPEN/PARTIAL_FILL orders at broker are **not** cancelled (manual action required)

---

## Cancel open orders after kill switch

```bash
# Via Zerodha Kite API (run from broker-service pod)
kubectl -n arthlogic-prod exec -it deploy/broker-service -- node scripts/cancel-all-open-orders.js
```

---

## Resume procedure

1. Root cause identified and documented
2. **Admin A** and **Admin B** agree to resume
3. Admin A clicks **Resume trading** in admin console (same 4-eyes flow)
4. Monitor for 15 minutes after resumption:
   - Order error rate: should return to baseline
   - Risk evaluation latency: p99 <50ms
   - Order fill rate: comparable to pre-incident

---

## Audit trail
All kill switch events are logged to `kill_switch_audit` table and admin_audit_log.
```sql
SELECT * FROM kill_switch_audit ORDER BY created_at DESC LIMIT 10;
```
