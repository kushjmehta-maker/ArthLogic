import type { Pool as PgPool } from 'pg';
import type { RedisClientType } from 'redis';
import { RiskOutcome } from '@arthlogic/common-types';
import type { OrderIntent, UserLimits, MarketContext, RiskEvaluation } from './types.js';
import * as rules from './rules.js';

const OUTCOME_SEVERITY: Record<RiskOutcome, number> = {
  [RiskOutcome.PASS]: 0,
  [RiskOutcome.WARN]: 1,
  [RiskOutcome.BLOCK]: 2,
};

/**
 * Evaluate all 20 risk rules against an order intent.
 * Fail-closed: any error in a rule is treated as BLOCK.
 * Returns the most severe outcome across all rules.
 */
export async function evaluateRisk(
  order: OrderIntent,
  limits: UserLimits,
  ctx: MarketContext,
  pool: PgPool,
  redis: RedisClientType,
): Promise<RiskEvaluation> {
  const start = performance.now();

  const ruleResults = await Promise.allSettled([
    // Synchronous rules (wrapped in Promise.resolve for uniform handling)
    Promise.resolve(rules.ruleKillSwitchGlobal(ctx)),
    Promise.resolve(rules.ruleKillSwitchUser(limits)),
    Promise.resolve(rules.ruleKillSwitchStrategy(order, limits)),
    Promise.resolve(rules.ruleInstrumentBlacklist(order, ctx)),
    Promise.resolve(rules.ruleAfterHours(order, ctx)),
    Promise.resolve(rules.ruleOrderValue(order, limits)),
    Promise.resolve(rules.ruleProductAllowed(order, limits)),
    Promise.resolve(rules.ruleCompliancePosture(order)),
    Promise.resolve(rules.rulePriceBand(order)),
    // Async rules
    rules.ruleMaxPendingOrders(order, limits, redis),
    rules.ruleOrderFrequency(order, limits, redis),
    rules.ruleDailyTurnover(order, limits, redis),
    rules.ruleDailyLoss(order, limits, pool),
    rules.ruleMaxPositions(order, limits, pool),
    rules.rulePositionConcentration(order, limits, pool),
    rules.ruleMarginSufficiency(order, pool),
    rules.ruleDuplicateOrder(order, redis),
    rules.ruleLeverageLimit(order, pool),
    // Sector concentration and net option premium are skipped in MVP (PASS)
    Promise.resolve({ rule: 'SECTOR_CONCENTRATION', outcome: RiskOutcome.PASS }),
    Promise.resolve({ rule: 'NET_OPTION_PREMIUM', outcome: RiskOutcome.PASS }),
  ]);

  const evaluated = ruleResults.map((r, idx) => {
    if (r.status === 'rejected') {
      // Fail-closed: rule evaluation error → BLOCK
      return {
        rule: `RULE_${idx}`,
        outcome: RiskOutcome.BLOCK,
        reason: `Rule evaluation error: ${String(r.reason)}`,
      };
    }
    return r.value;
  });

  // Aggregate: most severe outcome
  let finalOutcome = RiskOutcome.PASS;
  for (const r of evaluated) {
    if (OUTCOME_SEVERITY[r.outcome] > OUTCOME_SEVERITY[finalOutcome]) {
      finalOutcome = r.outcome;
    }
  }

  const durationMs = performance.now() - start;

  return {
    orderId: order.orderId,
    outcome: finalOutcome,
    rules: evaluated,
    evaluatedAt: new Date().toISOString(),
    durationMs,
  };
}
