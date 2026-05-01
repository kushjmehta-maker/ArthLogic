import type { Pool as PgPool } from 'pg';
import type { RedisClientType } from 'redis';
import { RiskOutcome } from '@arthlogic/common-types';
import type {
  OrderIntent, UserLimits, MarketContext, RiskRuleResult,
} from './types.js';
import { config } from '../config.js';

// ─── Rule helper ──────────────────────────────────────────────────────────────

function pass(rule: string): RiskRuleResult {
  return { rule, outcome: RiskOutcome.PASS };
}
function block(rule: string, reason: string): RiskRuleResult {
  return { rule, outcome: RiskOutcome.BLOCK, reason };
}
function warn(rule: string, reason: string): RiskRuleResult {
  return { rule, outcome: RiskOutcome.WARN, reason };
}

// ─── Synchronous rules (no I/O needed) ───────────────────────────────────────

export function ruleKillSwitchGlobal(ctx: MarketContext): RiskRuleResult {
  if (ctx.killSwitchGlobal) return block('KILL_SWITCH_GLOBAL', 'Global kill switch is active');
  return pass('KILL_SWITCH_GLOBAL');
}

export function ruleKillSwitchUser(limits: UserLimits): RiskRuleResult {
  if (limits.killSwitchUser) return block('KILL_SWITCH_USER', 'User kill switch is active');
  return pass('KILL_SWITCH_USER');
}

export function ruleKillSwitchStrategy(order: OrderIntent, limits: UserLimits): RiskRuleResult {
  if (order.strategyId && limits.killSwitchStrategyIds.includes(order.strategyId)) {
    return block('KILL_SWITCH_STRATEGY', `Strategy ${order.strategyId} kill switch is active`);
  }
  return pass('KILL_SWITCH_STRATEGY');
}

export function ruleInstrumentBlacklist(order: OrderIntent, ctx: MarketContext): RiskRuleResult {
  const sym = order.tradingSymbol.toUpperCase();
  const isin = order.isin?.toUpperCase() ?? '';
  if (ctx.blacklistedInstruments.has(sym) || (isin && ctx.blacklistedInstruments.has(isin))) {
    return block('INSTRUMENT_BLACKLIST', `Instrument ${sym} is blacklisted`);
  }
  return pass('INSTRUMENT_BLACKLIST');
}

export function ruleAfterHours(order: OrderIntent, ctx: MarketContext): RiskRuleResult {
  // NSE/BSE trading hours: 09:15 - 15:30 IST
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + istOffset);
  const hhmm = `${ist.getUTCHours().toString().padStart(2, '0')}:${ist.getUTCMinutes().toString().padStart(2, '0')}`;

  // CNC orders can be placed after hours (delivery)
  if (order.product === 'CNC') return pass('AFTER_HOURS_CHECK');

  if (hhmm < ctx.tradingHoursStart || hhmm > ctx.tradingHoursEnd) {
    return block('AFTER_HOURS_CHECK', `Market is closed. Hours: ${ctx.tradingHoursStart}-${ctx.tradingHoursEnd} IST`);
  }
  return pass('AFTER_HOURS_CHECK');
}

export function ruleOrderValue(order: OrderIntent, limits: UserLimits): RiskRuleResult {
  const price = order.price ?? 0n;
  if (price <= 0n) return pass('ORDER_VALUE_LIMIT'); // MARKET order — skip
  const value = price * BigInt(order.quantity);
  if (value > limits.maxOrderValuePaise) {
    return block('ORDER_VALUE_LIMIT', `Order value ${value} exceeds limit ${limits.maxOrderValuePaise}`);
  }
  return pass('ORDER_VALUE_LIMIT');
}

export function ruleProductAllowed(order: OrderIntent, limits: UserLimits): RiskRuleResult {
  if (!limits.allowedProducts.includes(order.product)) {
    return block('PRODUCT_NOT_ALLOWED', `Product ${order.product} not allowed for user risk band ${limits.riskBand}`);
  }
  return pass('PRODUCT_NOT_ALLOWED');
}

export function ruleCompliancePosture(order: OrderIntent): RiskRuleResult {
  // In tech_only posture: no order validation advisory required
  // In ra/ria posture: certain futures/options require compliance check
  if (config.COMPLIANCE_POSTURE === 'tech_only') return pass('COMPLIANCE_POSTURE');

  const derivativeExchanges = ['NFO', 'BFO', 'MCX', 'CDS'];
  if (derivativeExchanges.includes(order.exchange)) {
    return warn('COMPLIANCE_POSTURE', `Derivatives order in ${config.COMPLIANCE_POSTURE} posture — advisory disclosure required`);
  }
  return pass('COMPLIANCE_POSTURE');
}

export function rulePriceBand(order: OrderIntent): RiskRuleResult {
  // Guard against clearly erroneous prices (price sanity check)
  if (order.orderType === 'MARKET') return pass('PRICE_BAND_CHECK');
  const price = order.price ?? 0n;
  if (price <= 0n) {
    return block('PRICE_BAND_CHECK', 'Limit order price must be positive');
  }
  return pass('PRICE_BAND_CHECK');
}

// ─── Async rules (need Redis/Postgres) ───────────────────────────────────────

export async function ruleMaxPendingOrders(
  order: OrderIntent, limits: UserLimits, redis: RedisClientType,
): Promise<RiskRuleResult> {
  const key = `risk:pending:${order.userId}`;
  const count = await redis.get(key);
  const pending = parseInt(count ?? '0', 10);
  if (pending >= limits.maxPendingOrders) {
    return block('PENDING_ORDER_LIMIT', `${pending} pending orders >= limit ${limits.maxPendingOrders}`);
  }
  return pass('PENDING_ORDER_LIMIT');
}

export async function ruleOrderFrequency(
  order: OrderIntent, limits: UserLimits, redis: RedisClientType,
): Promise<RiskRuleResult> {
  const key = `risk:freq:${order.userId}`;
  const multi = redis.multi();
  multi.incr(key);
  multi.expireNX(key, 60); // 1-minute window
  const [count] = (await multi.exec()) as [number, ...unknown[]];
  if (count > limits.maxOrdersPerMinute) {
    return block('ORDER_FREQUENCY', `Order rate ${count}/min exceeds limit ${limits.maxOrdersPerMinute}`);
  }
  return pass('ORDER_FREQUENCY');
}

export async function ruleDailyTurnover(
  order: OrderIntent, limits: UserLimits, redis: RedisClientType,
): Promise<RiskRuleResult> {
  const today = new Date().toISOString().slice(0, 10);
  const key = `risk:turnover:${order.userId}:${today}`;
  const val = await redis.get(key);
  const current = BigInt(val ?? '0');

  const price = order.price ?? 0n;
  const orderValue = price * BigInt(order.quantity);

  if (current + orderValue > limits.maxDailyTurnoverPaise) {
    return block('DAILY_TURNOVER_LIMIT', `Daily turnover ${current + orderValue} would exceed limit ${limits.maxDailyTurnoverPaise}`);
  }
  return pass('DAILY_TURNOVER_LIMIT');
}

export async function ruleDailyLoss(
  order: OrderIntent, limits: UserLimits, pool: PgPool,
): Promise<RiskRuleResult> {
  const today = new Date().toISOString().slice(0, 10);
  const result = await pool.query<{ loss: string }>(
    `SELECT COALESCE(SUM(pnl_paise), 0) as loss
     FROM daily_pnl_cache
     WHERE user_id = $1 AND trade_date = $2 AND pnl_paise < 0`,
    [order.userId, today],
  );
  const loss = BigInt(result.rows[0]?.loss ?? '0');
  if (-loss >= limits.maxDailyLossPaise) {
    return block('DAILY_LOSS_LIMIT', `Daily loss ${-loss} has reached limit ${limits.maxDailyLossPaise}`);
  }
  return pass('DAILY_LOSS_LIMIT');
}

export async function ruleMaxPositions(
  order: OrderIntent, limits: UserLimits, pool: PgPool,
): Promise<RiskRuleResult> {
  if (order.side === 'SELL') return pass('MAX_POSITIONS');
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(DISTINCT trading_symbol) as count
     FROM open_positions WHERE user_id = $1 AND quantity != 0`,
    [order.userId],
  );
  const count = parseInt(result.rows[0]?.count ?? '0', 10);
  if (count >= limits.maxPositions) {
    return block('MAX_POSITIONS', `Open positions ${count} at limit ${limits.maxPositions}`);
  }
  return pass('MAX_POSITIONS');
}

export async function rulePositionConcentration(
  order: OrderIntent, limits: UserLimits, pool: PgPool,
): Promise<RiskRuleResult> {
  if (order.side === 'SELL') return pass('POSITION_CONCENTRATION');

  const portfolioResult = await pool.query<{ total: string }>(
    `SELECT COALESCE(SUM(market_value_paise), 0) as total FROM open_positions WHERE user_id = $1`,
    [order.userId],
  );
  const portfolioValue = BigInt(portfolioResult.rows[0]?.total ?? '0');
  if (portfolioValue === 0n) return pass('POSITION_CONCENTRATION');

  const price = order.price ?? 0n;
  const orderValue = price * BigInt(order.quantity);
  const posResult = await pool.query<{ value: string }>(
    `SELECT COALESCE(SUM(market_value_paise), 0) as value FROM open_positions
     WHERE user_id = $1 AND trading_symbol = $2`,
    [order.userId, order.tradingSymbol],
  );
  const currentValue = BigInt(posResult.rows[0]?.value ?? '0');
  const newConcentration = Number((currentValue + orderValue) * 10000n / portfolioValue) / 100;

  if (newConcentration > limits.maxPositionConcentrationPct) {
    return block('POSITION_CONCENTRATION', `Position concentration ${newConcentration.toFixed(1)}% would exceed limit ${limits.maxPositionConcentrationPct}%`);
  }
  return pass('POSITION_CONCENTRATION');
}

export async function ruleMarginSufficiency(
  order: OrderIntent, pool: PgPool,
): Promise<RiskRuleResult> {
  // For simplicity: check if user has enough available margin
  // In production: call broker margin API
  if (order.product === 'CNC') return pass('MARGIN_SUFFICIENCY');

  const marginResult = await pool.query<{ available: string }>(
    `SELECT COALESCE(available_margin_paise, 0) as available FROM user_margin_cache WHERE user_id = $1`,
    [order.userId],
  );
  if (!marginResult.rowCount) {
    return warn('MARGIN_SUFFICIENCY', 'Margin data unavailable — cannot verify sufficiency');
  }

  const available = BigInt(marginResult.rows[0].available);
  const price = order.price ?? 0n;
  const required = (price * BigInt(order.quantity)) / (order.product === 'MIS' ? 5n : 1n);

  if (available < required) {
    return block('MARGIN_SUFFICIENCY', `Available margin ${available} < required ${required}`);
  }
  return pass('MARGIN_SUFFICIENCY');
}

export async function ruleDuplicateOrder(
  order: OrderIntent, redis: RedisClientType,
): Promise<RiskRuleResult> {
  const key = `risk:idem:${order.idempotencyKey}`;
  const existing = await redis.get(key);
  if (existing) {
    return block('DUPLICATE_ORDER', `Duplicate idempotency key: ${order.idempotencyKey}`);
  }
  // Mark as seen for 5 minutes
  await redis.set(key, '1', { EX: 300 });
  return pass('DUPLICATE_ORDER');
}

export async function ruleLeverageLimit(
  order: OrderIntent, pool: PgPool,
): Promise<RiskRuleResult> {
  // MIS: 5x, NRML: 1x, CNC: 1x
  const maxLeverage = order.product === 'MIS' ? 5 : 1;
  const marginResult = await pool.query<{ available: string }>(
    `SELECT COALESCE(available_margin_paise, 0) as available FROM user_margin_cache WHERE user_id = $1`,
    [order.userId],
  );
  const available = BigInt(marginResult.rows[0]?.available ?? '0');
  if (available === 0n) return pass('LEVERAGE_LIMIT'); // skip if no data

  const price = order.price ?? 0n;
  const orderValue = price * BigInt(order.quantity);
  const requiredMargin = orderValue / BigInt(maxLeverage);

  if (available < requiredMargin) {
    return block('LEVERAGE_LIMIT', `Insufficient margin for ${maxLeverage}x leverage: need ${requiredMargin}, have ${available}`);
  }
  return pass('LEVERAGE_LIMIT');
}
