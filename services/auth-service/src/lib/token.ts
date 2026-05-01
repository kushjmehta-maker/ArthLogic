import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

export interface AccessTokenPayload {
  sub: string;          // userId
  email: string;
  role: string;
  sessionId: string;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  sub: string;          // userId
  sessionId: string;
  jti: string;          // unique refresh token id for revocation
  iat?: number;
  exp?: number;
}

export function signAccessToken(
  payload: Omit<AccessTokenPayload, 'iat' | 'exp'>,
  privateKey: string,
  ttlSeconds: number,
): string {
  return jwt.sign(payload, privateKey, {
    algorithm: 'EdDSA',
    expiresIn: ttlSeconds,
  } as jwt.SignOptions);
}

export function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'jti' | 'iat' | 'exp'>,
  privateKey: string,
  ttlSeconds: number,
): string {
  const withJti: Omit<RefreshTokenPayload, 'iat' | 'exp'> = {
    ...payload,
    jti: randomUUID(),
  };
  return jwt.sign(withJti, privateKey, {
    algorithm: 'EdDSA',
    expiresIn: ttlSeconds,
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string, publicKey: string): AccessTokenPayload {
  return jwt.verify(token, publicKey, { algorithms: ['EdDSA'] }) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string, publicKey: string): RefreshTokenPayload {
  return jwt.verify(token, publicKey, { algorithms: ['EdDSA'] }) as RefreshTokenPayload;
}

export function decodeTokenUnsafe(token: string): Record<string, unknown> | null {
  return jwt.decode(token) as Record<string, unknown> | null;
}
