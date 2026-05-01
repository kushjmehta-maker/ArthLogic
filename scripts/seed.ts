#!/usr/bin/env tsx
/**
 * seed.ts — seed databases with minimal dev data.
 * Phase 1: inserts a test user into auth-service DB.
 */
import { createHash } from 'crypto';

// NOTE: argon2 is not available at seed time without running install first.
// We use a sha256 placeholder in dev seed only. NEVER in production.

const POSTGRES_CONFIG = {
  host: process.env.POSTGRES_HOST ?? 'localhost',
  port: parseInt(process.env.POSTGRES_PORT ?? '5432'),
  user: process.env.POSTGRES_USER ?? 'arthlogic_app',
  password: process.env.POSTGRES_PASSWORD ?? 'arthlogic_dev_password',
};

console.log('\n🌱 Arthlogic — Seeding dev databases\n');
console.log('Postgres:', `${POSTGRES_CONFIG.host}:${POSTGRES_CONFIG.port}`);
console.log('\n⚠️  Phase 1 seed is a no-op placeholder.');
console.log('Real seed data will be added in Phase 2 (auth-service bootstrap).\n');

// Placeholder: actual seeding uses the pg client once services are up.
const testPasswordHash = createHash('sha256').update('test_password_dev_only').digest('hex');
console.log(`Test user seed hash (dev only): ${testPasswordHash.slice(0, 16)}...`);
console.log('\n✅ Seed complete\n');
