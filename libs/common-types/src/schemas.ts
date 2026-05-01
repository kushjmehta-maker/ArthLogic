import { z } from 'zod';

import {
  OrderSide,
  OrderType,
  Product,
  Exchange,
  Segment,
  AssetClass,
  UserRole,
  UserStatus,
} from './enums.js';

// ─── Primitives ──────────────────────────────────────────────────────────────

export const ZodUUID = z.string().uuid();
export const ZodISOTimestamp = z.string().datetime({ offset: false });
export const ZodPaise = z.bigint().nonnegative();

// ─── User ────────────────────────────────────────────────────────────────────

export const UserSchema = z.object({
  id: ZodUUID,
  email: z.string().email(),
  phone: z.string().regex(/^\+[1-9]\d{1,14}$/).optional(), // E.164
  status: z.nativeEnum(UserStatus),
  role: z.nativeEnum(UserRole),
  mfaEnabled: z.boolean(),
  emailVerifiedAt: ZodISOTimestamp.nullable(),
  phoneVerifiedAt: ZodISOTimestamp.nullable(),
  createdAt: ZodISOTimestamp,
  updatedAt: ZodISOTimestamp,
});

export type User = z.infer<typeof UserSchema>;

// ─── Order Intent ─────────────────────────────────────────────────────────────
// The canonical request object from strategy-engine → order-service

export const OrderIntentSchema = z.object({
  idempotencyKey: z.string().min(1).max(100),
  deploymentId: ZodUUID.nullable(),
  brokerAccountId: ZodUUID,
  instrumentId: ZodUUID,
  side: z.nativeEnum(OrderSide),
  product: z.nativeEnum(Product),
  orderType: z.nativeEnum(OrderType),
  quantity: z.number().int().positive(),
  /** Limit price in paise; required for LIMIT and SL orders */
  price: z.bigint().nonnegative().nullable(),
  /** Trigger price in paise; required for SL/SL_M */
  triggerPrice: z.bigint().nonnegative().nullable(),
  /** Context for audit and risk engine */
  meta: z.record(z.unknown()).optional(),
});

export type OrderIntent = z.infer<typeof OrderIntentSchema>;

// ─── Instrument ───────────────────────────────────────────────────────────────

export const InstrumentSchema = z.object({
  id: ZodUUID,
  exchange: z.nativeEnum(Exchange),
  segment: z.nativeEnum(Segment),
  assetClass: z.nativeEnum(AssetClass),
  symbol: z.string(),
  isin: z.string().nullable(),
  token: z.string(),
  lotSize: z.number().int().positive(),
  tickSize: z.number().positive(),
  expiry: z.string().nullable(), // ISO date string for F&O
  strike: z.number().nullable(),
  optType: z.enum(['CE', 'PE']).nullable(),
});

export type Instrument = z.infer<typeof InstrumentSchema>;

// ─── Health response ──────────────────────────────────────────────────────────

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  service: z.string(),
  version: z.string(),
  uptime: z.number(),
  timestamp: ZodISOTimestamp,
  checks: z.record(z.enum(['ok', 'fail'])).optional(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// ─── Error response ───────────────────────────────────────────────────────────

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    traceId: z.string().optional(),
    details: z.unknown().optional(),
  }),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
