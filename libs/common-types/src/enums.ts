// @arthlogic/common-types — Enums
// All domain enumerations shared across services.

export enum OrderState {
  DRAFT = 'DRAFT',
  RISK_PENDING = 'RISK_PENDING',
  RISK_BLOCKED = 'RISK_BLOCKED',
  QUEUED = 'QUEUED',
  SENT_TO_BROKER = 'SENT_TO_BROKER',
  OPEN = 'OPEN',
  PARTIALLY_FILLED = 'PARTIALLY_FILLED',
  FILLED = 'FILLED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
  FAILED = 'FAILED',
  UNKNOWN_AT_BROKER = 'UNKNOWN_AT_BROKER',
  RECONCILED = 'RECONCILED',
}

/** Terminal states — no further transitions possible */
export const TERMINAL_ORDER_STATES = new Set<OrderState>([
  OrderState.RISK_BLOCKED,
  OrderState.FILLED,
  OrderState.CANCELLED,
  OrderState.REJECTED,
  OrderState.FAILED,
  OrderState.RECONCILED,
]);

export enum OrderSide {
  BUY = 'BUY',
  SELL = 'SELL',
}

export enum Product {
  CNC = 'CNC', // Cash and Carry (delivery)
  MIS = 'MIS', // Margin Intraday Square-off
  NRML = 'NRML', // Normal (F&O overnight)
}

export enum OrderType {
  MARKET = 'MARKET',
  LIMIT = 'LIMIT',
  SL = 'SL', // Stop-loss limit
  SL_M = 'SL_M', // Stop-loss market
}

export enum AssetClass {
  EQUITY = 'EQUITY',
  FNO = 'FNO', // Futures & Options
  CURRENCY = 'CURRENCY',
  COMMODITY = 'COMMODITY',
}

export enum Exchange {
  NSE = 'NSE',
  BSE = 'BSE',
  NFO = 'NFO', // NSE F&O
  BFO = 'BFO', // BSE F&O
  CDS = 'CDS', // Currency Derivatives
  MCX = 'MCX', // Commodity
}

export enum Segment {
  EQ = 'EQ',
  FUT = 'FUT',
  OPT = 'OPT',
}

export enum RiskOutcome {
  PASS = 'PASS',
  BLOCK = 'BLOCK',
  WARN = 'WARN',
}

export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
  COMPLIANCE = 'compliance',
  SUPPORT = 'support',
  BOT = 'bot',
}

export enum UserStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CLOSED = 'closed',
}

export enum BrokerAccountStatus {
  LINKED = 'linked',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum StrategyStatus {
  PUBLISHED = 'published',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum DeploymentStatus {
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPED = 'stopped',
}

export enum KillSwitchState {
  ARMED = 'armed',
  ENGAGED = 'engaged',
}

export enum CompliancePosture {
  TECH_ONLY = 'tech_only',
  RA = 'ra',
  RIA = 'ria',
}

export enum NotificationChannel {
  INAPP = 'inapp',
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
}

export enum RiskBand {
  CONSERVATIVE = 'conservative',
  MODERATE = 'moderate',
  AGGRESSIVE = 'aggressive',
}
