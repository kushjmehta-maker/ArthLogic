import jwt from 'jsonwebtoken';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  sessionId: string;
}

export function verifyAccessToken(token: string, publicKey: string): AccessTokenPayload {
  return jwt.verify(token, publicKey, { algorithms: ['EdDSA'] }) as AccessTokenPayload;
}
