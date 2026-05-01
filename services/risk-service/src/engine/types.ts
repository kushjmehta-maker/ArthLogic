import type { RiskOutcome, OrderSide, OrderType, Product, Exchange } from '@arthlogic/common-types';

export interface OrderIntent {
  orderId: string;
  userId: string;
  strategyId?: string;
  broker: string;
  exchange: Exchange;
  tradingSymbol: string;
  isin?: string;
  side: OrderSide;
  product: Product;
  orderType: OrderType;
  quantity: number;
  price?: bigint;         // paise; optional for MARKET orders
  triggerPrice?: bigint;
  idempotencyKey: string;
}

export interface UserLimits {
  userId: string;
  maxOrderValuePaise: bigint;
  maxDailyLossPaise: bigint;
  maxDailyTurnoverPaise: bigint;
  maxPositionConcentrationPct: number;
  maxPositions: number;
  maxPendingOrders: number;
  maxOrdersPerMinute: number;
  allowedProducts: string[];
  killSwitchUser: boolean;
  killSwitchStrategyIds: string[];
  riskBand: string;
}

export interface MarketContext {
  killSwitchGlobal: boolean;
  tradingHoursStart: string;  // HH:MM IST
  tradingHoursEnd: string;
  blacklistedInstruments: Set<string>;
}

export interface RiskRuleResult {
  rule: string;
  outcome: RiskOutcome;
  reason?: string;
}

export interface RiskEvaluation {
  orderId: string;
  outcome: RiskOutcome;        // final decision: most severe of all rules
  rules: RiskRuleResult[];
  evaluatedAt: string;
  durationMs: number;
}
