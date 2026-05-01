# Runbook: Broker Token Refresh Failure

**Alert:** `BrokerTokenExpiringSoon` — token expires in <1 hour  
**Service:** broker-service  
**Impact:** All live trading stops at token expiry (6AM IST daily)

---

## Background
Zerodha Kite Connect access tokens expire at 6AM IST every day. Refresh requires:
1. User clicks "Login with Zerodha" in the app
2. Kite returns a `request_token` in the callback URL
3. broker-service exchanges it for an `access_token` (SHA256 checksum auth)
4. Token stored AES-256-GCM encrypted in `broker_accounts.encrypted_access_token`

---

## Automated refresh (normal flow)
The broker-service has a scheduled job at 6:05AM IST that:
1. Checks which users have active strategies
2. Sends email/SMS reminding them to re-authenticate
3. Users click the auth link before market open (9:15AM IST)

---

## Diagnosis

### Check token status
```bash
kubectl -n arthlogic-prod exec -it deploy/broker-service -- \
  curl -s http://localhost:3003/internal/token-status | jq '.'
```

### Check which users have expired tokens
```sql
SELECT u.email, ba.broker_name, ba.token_expires_at
FROM broker_accounts ba
JOIN users u ON u.id = ba.user_id
WHERE ba.is_active = true
  AND ba.token_expires_at < NOW() + INTERVAL '2 hours'
ORDER BY ba.token_expires_at;
```

---

## Remediation

### Send re-auth notifications manually
```bash
kubectl -n arthlogic-prod exec -it deploy/broker-service -- \
  node scripts/send-reauth-notifications.js
```

### Pause strategies for users with expired tokens
```sql
UPDATE strategy_deployments
SET status = 'PAUSED', pause_reason = 'BROKER_TOKEN_EXPIRED'
WHERE user_id IN (
  SELECT user_id FROM broker_accounts
  WHERE is_active = true AND token_expires_at < NOW()
);
```

### Manual token refresh for test/internal accounts
If this is an internal/test account, use the Kite developer console to generate a token manually and update via:
```sql
UPDATE broker_accounts
SET encrypted_access_token = '<encrypted_token>',
    token_expires_at = '2026-01-01 00:30:00+00'
WHERE id = '<account_id>';
```

---

## Prevention
- Monitor `broker_token_expires_in_seconds` metric
- Alert at 2h before expiry for users with ACTIVE strategy deployments
- Consider OAuth2 refresh token support when Zerodha adds it to Kite API v3
