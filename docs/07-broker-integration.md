# 07 — Broker Integration

## Goal
A clean adapter pattern that lets us add new brokers without touching
the rest of the system. Zerodha (Kite Connect) is the v1 adapter;
AngelOne SmartAPI, Dhan, Upstox, IIFL, and Fyers are roadmap.

## Adapter interface (TypeScript)

```ts
// libs/broker-adapter/src/index.ts
export interface BrokerAdapter {
  readonly id: string;                    // "zerodha"
  readonly capabilities: BrokerCapabilities;

  // Auth
  buildOAuthUrl(state: string): string;
  handleOAuthCallback(params: Record<string, string>): Promise<BrokerTokens>;
  refreshTokens(tokens: BrokerTokens): Promise<BrokerTokens>;

  // Orders
  placeOrder(req: PlaceOrderRequest): Promise<PlaceOrderResult>;
  modifyOrder(req: ModifyOrderRequest): Promise<ModifyOrderResult>;
  cancelOrder(req: CancelOrderRequest): Promise<CancelOrderResult>;
  getOrder(req: GetOrderRequest): Promise<OrderSnapshot>;

  // Account
  getMargins(account: BrokerAccountRef): Promise<Margins>;
  getPositions(account: BrokerAccountRef): Promise<Position[]>;
  getHoldings(account: BrokerAccountRef): Promise<Holding[]>;
  getOrderbook(account: BrokerAccountRef): Promise<OrderSnapshot[]>;

  // Market data
  subscribeTicks(symbols: InstrumentRef[], onTick: (t: Tick) => void): Subscription;
  getQuote(symbols: InstrumentRef[]): Promise<Record<string, Quote>>;

  // Webhooks (optional capability)
  verifyWebhookSignature?(headers: Record<string, string>, body: string): boolean;
}
```

`BrokerCapabilities` is a discriminated record describing supported
exchanges, segments, order types, and webhook availability. The OMS
checks capabilities before sending an order.

## Error model
Every broker error is normalised to one of:
- `BrokerErrors.MarginInsufficient`
- `BrokerErrors.InvalidPriceOrTick`
- `BrokerErrors.SymbolNotTradable`
- `BrokerErrors.RateLimited`
- `BrokerErrors.AuthExpired`
- `BrokerErrors.NetworkTimeout`
- `BrokerErrors.UnknownAtBroker` *(triggers reconciliation path)*
- `BrokerErrors.Unknown` *(catch-all → reconciliation)*

OMS state machine reads the error class to decide retry / fail / reconcile.

## Zerodha Kite Connect specifics

### Auth flow
1. We register the platform as a Kite Connect app (one-time, by us).
2. User clicks "Connect Zerodha" → we redirect to
   `https://kite.zerodha.com/connect/login?api_key=...&v=3&state=...`.
3. On consent, Zerodha redirects back with `request_token`.
4. We POST to `/session/token` with `api_key`, `request_token`,
   `checksum (sha256(api_key + request_token + api_secret))` to get
   `access_token`.
5. Store encrypted `access_token` in `broker_tokens`. Daily expiry
   (~6:00 AM IST next day); user re-consents daily (Kite Connect
   property).
6. We build a "auto-relogin reminder" UX so users can re-connect each
   morning with a tap, and any deployments without a fresh token are
   paused until relogin.

### Order placement
- Endpoint: `POST /orders/{variety}` (regular, amo, co, iceberg, etc.).
- Required headers: `X-Kite-Version: 3`, `Authorization: token <api_key>:<access_token>`.
- Idempotency: Kite uses `tag` field — we put our `idempotency_key` here.
- Rate limits: 10 req/sec per user; 200 orders/minute. We token-bucket.

### Order modify / cancel
- `PUT /orders/{variety}/{order_id}`, `DELETE /orders/{variety}/{order_id}`.
- Same rate limits; we serialize per-account in Redis to avoid races.

### Live updates
- WebSocket: `wss://ws.kite.trade?api_key=...&access_token=...`
- We subscribe to instrument tokens we care about (per active strategies).
- Order updates: postback URL or WebSocket events.
- We prefer postbacks (HTTP) for order state changes — easier to dedup.

### Postback / webhook
- Configure postback URL `https://api.arthlogic.in/webhooks/zerodha/orders`
- HMAC verification using `api_secret` header `x-kite-signature`.
- We dedup using `webhook_events.dedupe_key = order_id + status + filled_qty`.

### Margin & holdings
- `GET /user/margins` — segment-wise (equity/commodity).
- `GET /portfolio/positions` and `/portfolio/holdings`.
- We cache margins for 30s; positions for 10s.

### Instruments file
- `GET /instruments` returns a CSV with the full instrument master.
- Refreshed daily 8:30 AM IST and stored in Postgres.

## Reconciliation

A scheduled reconciliation job runs:
- Every 60 seconds: orders in `SENT_TO_BROKER` or `UNKNOWN_AT_BROKER`
  → poll broker `getOrder` and update.
- Every 5 minutes: positions and holdings sync vs. our portfolio table;
  flag drift.
- End of day (15:35 IST): full orderbook + tradebook sync; archive
  any order without a terminal state.

## Multi-broker future-proofing
- All data stores reference `broker_id` and `broker_account_id`.
- Strategies declare required capabilities; deployment fails if the
  user's broker doesn't support them.
- A "broker preference" per user in case they have multiple linked.
- Future brokers in priority order:
  1. **AngelOne SmartAPI** — large user base, decent APIs, postback support.
  2. **Dhan** — well-documented APIs, growing user base.
  3. **Upstox** — established player.
  4. **IIFL** — slower API but legacy install base.
  5. **Fyers** — strong with options traders.

## Test strategy
- A `MockBroker` adapter that simulates fills, partial fills,
  rejections, timeouts, and rate limits — used in unit and integration
  tests.
- A staging Zerodha account dedicated to integration testing during
  business hours (we keep a tiny ₹1L float).
- Recorded HTTP fixtures for replay tests (using nock).

## Operational concerns
- Token refresh window: re-auth daily for Kite Connect users; build
  a friendly daily prompt.
- Weekend / holiday handling: instrument refresh skips holidays.
- Broker outage: circuit breaker in broker-service per broker; on
  open circuit, OMS fails new orders fast and notifies users.
- Compliance: every broker adapter must register strategies with the
  exchange via the broker's algo registration flow when applicable.
