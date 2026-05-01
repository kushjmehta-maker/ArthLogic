# Runbook: Deployment Rollback

**Use when:** A new deployment causes regressions in error rate, latency, or business metrics.

---

## Rollback decision criteria
- Error rate increases >2x baseline within 5 minutes of deployment
- p99 latency increases >50% within 5 minutes
- Business metric anomaly: order fill rate drops, auth success rate drops
- Crash loops: `kubectl get pods` shows `CrashLoopBackOff`

---

## Quick rollback (ArgoCD)

### Via ArgoCD UI
1. Open ArgoCD dashboard
2. Select `arthlogic-prod` application
3. Click **History** → find previous revision → **Rollback**
4. ArgoCD syncs the previous Helm release

### Via CLI
```bash
# Get ArgoCD revision history
argocd app history arthlogic-prod

# Roll back to previous revision
argocd app rollback arthlogic-prod <revision-id>
```

---

## Service-specific rollback

### Rollback a single service image
```bash
# Get rollout history
kubectl -n arthlogic-prod rollout history deploy/order-service

# Roll back one step
kubectl -n arthlogic-prod rollout undo deploy/order-service

# Roll back to specific revision
kubectl -n arthlogic-prod rollout undo deploy/order-service --to-revision=3
```

### Verify rollback
```bash
# Check rollout status
kubectl -n arthlogic-prod rollout status deploy/order-service

# Check pod image
kubectl -n arthlogic-prod get pods -l app=order-service -o jsonpath='{.items[0].spec.containers[0].image}'
```

---

## Database migration rollback
If the release included a migration that needs reverting:
```bash
# Run the down migration
kubectl -n arthlogic-prod run migration-rollback \
  --image=<service-image> \
  --rm -it \
  --restart=Never \
  --env="DATABASE_URL=$DATABASE_URL" \
  -- node-pg-migrate -m migrations down 1
```

**Warning:** Only roll back migrations if no production data was written in the new schema format. Otherwise, take a DB snapshot first.

---

## Post-rollback checklist
- [ ] Error rate back to baseline
- [ ] Latency p99 back to baseline
- [ ] Kill switch status: GREEN
- [ ] Open incident in PagerDuty
- [ ] Root cause documented in `docs/incidents/`
- [ ] Fix forward with a hotfix PR
