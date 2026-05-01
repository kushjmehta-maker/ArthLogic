import type { Pool as PgPool } from 'pg';
import type { RedisClientType } from 'redis';
import type { UserLimits, MarketContext } from './types.js';

const DEFAULT_LIMITS: Omit<UserLimits, 'userId'> = {
  maxOrderValuePaise: 1_000_000_00n,       // ₹1,00,000
  maxDailyLossPaise: 5_000_00n,             // ₹5,000
  maxDailyTurnoverPaise: 10_000_000_00n,    // ₹1,00,00,000
  maxPositionConcentrationPct: 25,
  maxPositions: 20,
  maxPendingOrders: 10,
  maxOrdersPerMinute: 30,
  allowedProducts: ['CNC', 'MIS'],
  killSwitchUser: false,
  killSwitchStrategyIds: [],
  riskBand: 'MODERATE',
};

const RISK_BAND_OVERRIDES: Record<string, Partial<typeof DEFAULT_LIMITS>> = {
  CONSERVATIVE: {
    maxOrderValuePaise: 200_000_00n,        // ₹2,00,000
    maxDailyLossPaise: 2_000_00n,            // ₹2,000
    maxPositionConcentrationPct: 20,
    allowedProducts: ['CNC'],
  },
  MODERATE: {}, // defaults
  AGGRESSIVE: {
    maxOrderValuePaise: 5_000_000_00n,      // ₹50,00,000
    maxDailyLossPaise: 25_000_00n,           // ₹25,000
    maxDailyTurnoverPaise: 50_000_000_00n,   // ₹5 Cr
    maxPositionConcentrationPct: 35,
    allowedProducts: ['CNC', 'MIS', 'NRML'],
  },
  SPECULATIVE: {
    maxOrderValuePaise: 20_000_000_00n,     // ₹2 Cr
    maxDailyLossPaise: 100_000_00n,          // ₹1,00,000
    maxDailyTurnoverPaise: 200_000_000_00n,  // ₹20 Cr
    maxPositionConcentrationPct: 50,
    maxPositions: 50,
    allowedProducts: ['CNC', 'MIS', 'NRML'],
  },
};

/**
 * Load user limits from DB (user-level > strategy-level > global defaults).
 * Results are cached in Redis for 5 minutes.
 */
export async function loadUserLimits(
  userId: string,
  pool: PgPool,
  redis: RedisClientType,
): Promise<UserLimits> {
  const cacheKey = `risk:limits:${userId}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    const parsed = JSON.parse(cached) as UserLimits;
    // Revive BigInt fields
    parsed.maxOrderValuePaise = BigInt(parsed.maxOrderValuePaise);
    parsed.maxDailyLossPaise = BigInt(parsed.maxDailyLossPaise);
    parsed.maxDailyTurnoverPaise = BigInt(parsed.maxDailyTurnoverPaise);
    return parsed;
  }

  const row = await pool.query<{
    risk_band: string;
    kill_switch: boolean;
    kill_switch_strategies: string[];
    max_order_value_paise: string | null;
    max_daily_loss_paise: string | null;
    max_daily_turnover_paise: string | null;
  }>(
    `SELECT r.risk_band, ul.kill_switch, ul.kill_switch_strategies,
            ul.max_order_value_paise, ul.max_daily_loss_paise, ul.max_daily_turnover_paise
     FROM user_risk_limits ul
     JOIN risk_profiles r ON r.user_id = ul.user_id
     WHERE ul.user_id = $1`,
    [userId],
  );

  const riskBand = row.rows[0]?.risk_band ?? 'MODERATE';
  const bandOverride = RISK_BAND_OVERRIDES[riskBand] ?? {};

  const limits: UserLimits = {
    userId,
    ...DEFAULT_LIMITS,
    ...bandOverride,
    riskBand,
    killSwitchUser: row.rows[0]?.kill_switch ?? false,
    killSwitchStrategyIds: row.rows[0]?.kill_switch_strategies ?? [],
    ...(row.rows[0]?.max_order_value_paise
      ? { maxOrderValuePaise: BigInt(row.rows[0].max_order_value_paise) } : {}),
    ...(row.rows[0]?.max_daily_loss_paise
      ? { maxDailyLossPaise: BigInt(row.rows[0].max_daily_loss_paise) } : {}),
    ...(row.rows[0]?.max_daily_turnover_paise
      ? { maxDailyTurnoverPaise: BigInt(row.rows[0].max_daily_turnover_paise) } : {}),
  };

  // Cache for 5 minutes (JSON serializes BigInt as string via replacer)
  await redis.set(
    cacheKey,
    JSON.stringify(limits, (_, v) => (typeof v === 'bigint' ? v.toString() : v)),
    { EX: 300 },
  );

  return limits;
}

const GLOBAL_KILL_SWITCH_KEY = 'risk:global:kill_switch';
const BLACKLIST_KEY = 'risk:blacklist';

export async function loadMarketContext(redis: RedisClientType): Promise<MarketContext> {
  const [ks, blacklistMembers] = await Promise.all([
    redis.get(GLOBAL_KILL_SWITCH_KEY),
    redis.sMembers(BLACKLIST_KEY),
  ]);

  return {
    killSwitchGlobal: ks === '1',
    tradingHoursStart: '09:15',
    tradingHoursEnd: '15:30',
    blacklistedInstruments: new Set(blacklistMembers),
  };
}

export async function setGlobalKillSwitch(
  enabled: boolean, redis: RedisClientType,
): Promise<void> {
  if (enabled) {
    await redis.set(GLOBAL_KILL_SWITCH_KEY, '1');
  } else {
    await redis.del(GLOBAL_KILL_SWITCH_KEY);
  }
}

export async function setUserKillSwitch(
  userId: string, enabled: boolean, pool: PgPool, redis: RedisClientType,
): Promise<void> {
  await pool.query(
    `INSERT INTO user_risk_limits (user_id, kill_switch)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET kill_switch = $2`,
    [userId, enabled],
  );
  // Invalidate cache
  await redis.del(`risk:limits:${userId}`);
}
