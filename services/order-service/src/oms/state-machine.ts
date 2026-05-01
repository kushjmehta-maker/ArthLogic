import { OrderState, TERMINAL_ORDER_STATES } from '@arthlogic/common-types';

// ─── Allowed transitions ──────────────────────────────────────────────────────

const TRANSITIONS: Readonly<Record<OrderState, ReadonlyArray<OrderState>>> = {
  [OrderState.PENDING]: [OrderState.VALIDATION, OrderState.REJECTED],
  [OrderState.VALIDATION]: [OrderState.VALIDATED, OrderState.REJECTED],
  [OrderState.VALIDATED]: [OrderState.SUBMITTED, OrderState.REJECTED],
  [OrderState.SUBMITTED]: [OrderState.OPEN, OrderState.REJECTED, OrderState.UNKNOWN_AT_BROKER],
  [OrderState.OPEN]: [
    OrderState.PARTIAL_FILL,
    OrderState.FILLED,
    OrderState.CANCELLED,
    OrderState.TRIGGER_PENDING,
    OrderState.UNKNOWN_AT_BROKER,
  ],
  [OrderState.PARTIAL_FILL]: [OrderState.FILLED, OrderState.CANCELLED, OrderState.UNKNOWN_AT_BROKER],
  [OrderState.TRIGGER_PENDING]: [OrderState.OPEN, OrderState.CANCELLED, OrderState.UNKNOWN_AT_BROKER],
  [OrderState.UNKNOWN_AT_BROKER]: [OrderState.OPEN, OrderState.FILLED, OrderState.CANCELLED, OrderState.REJECTED],
  // Terminal states: no outgoing transitions
  [OrderState.FILLED]: [],
  [OrderState.REJECTED]: [],
  [OrderState.CANCELLED]: [],
};

export class OrderStateMachineError extends Error {
  constructor(
    public readonly from: OrderState,
    public readonly to: OrderState,
  ) {
    super(`Invalid state transition: ${from} → ${to}`);
    this.name = 'OrderStateMachineError';
  }
}

export function assertTransition(from: OrderState, to: OrderState): void {
  if (TERMINAL_ORDER_STATES.has(from)) {
    throw new OrderStateMachineError(from, to);
  }
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new OrderStateMachineError(from, to);
  }
}

export function isTerminal(state: OrderState): boolean {
  return TERMINAL_ORDER_STATES.has(state);
}

export function canTransition(from: OrderState, to: OrderState): boolean {
  if (TERMINAL_ORDER_STATES.has(from)) return false;
  return (TRANSITIONS[from] ?? []).includes(to);
}
