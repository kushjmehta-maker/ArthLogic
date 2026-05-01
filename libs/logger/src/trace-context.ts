import { AsyncLocalStorage } from 'async_hooks';

/** Trace context propagated via AsyncLocalStorage */
export interface TraceContext {
  traceId?: string;
  requestId?: string;
  userId?: string;
  sessionId?: string;
}

export const traceStorage = new AsyncLocalStorage<TraceContext>();

export function getTraceContext(): TraceContext {
  return traceStorage.getStore() ?? {};
}

export function runWithTrace<T>(ctx: TraceContext, fn: () => T): T {
  return traceStorage.run(ctx, fn);
}
