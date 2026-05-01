#!/usr/bin/env tsx
/**
 * verify-healthz.ts — hit every service's /healthz and report green/red.
 * Usage: tsx scripts/verify-healthz.ts
 *        pnpm verify
 *        make verify
 */

interface ServiceDef {
  name: string;
  url: string;
  type: 'ts' | 'py';
}

const SERVICES: ServiceDef[] = [
  { name: 'api-gateway',          url: 'http://localhost:3000', type: 'ts' },
  { name: 'auth-service',         url: 'http://localhost:3001', type: 'ts' },
  { name: 'user-service',         url: 'http://localhost:3002', type: 'ts' },
  { name: 'strategy-service',     url: 'http://localhost:3003', type: 'ts' },
  { name: 'risk-service',         url: 'http://localhost:3004', type: 'ts' },
  { name: 'order-service',        url: 'http://localhost:3005', type: 'ts' },
  { name: 'broker-service',       url: 'http://localhost:3006', type: 'ts' },
  { name: 'portfolio-service',    url: 'http://localhost:3007', type: 'ts' },
  { name: 'notification-service', url: 'http://localhost:3008', type: 'ts' },
  { name: 'billing-service',      url: 'http://localhost:3009', type: 'ts' },
  { name: 'mock-broker',          url: 'http://localhost:3010', type: 'ts' },
  { name: 'strategy-engine',      url: 'http://localhost:4001', type: 'py' },
  { name: 'backtesting-engine',   url: 'http://localhost:4002', type: 'py' },
];

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

interface CheckResult {
  name: string;
  ok: boolean;
  status?: number;
  latencyMs?: number;
  error?: string;
  body?: unknown;
}

async function checkHealth(svc: ServiceDef, timeoutMs = 3000): Promise<CheckResult> {
  const url = `${svc.url}/healthz`;
  const start = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    const latencyMs = Date.now() - start;
    const body = res.ok ? await res.json() : undefined;
    return { name: svc.name, ok: res.ok, status: res.status, latencyMs, body };
  } catch (e) {
    const latencyMs = Date.now() - start;
    const error = e instanceof Error ? e.message : String(e);
    return { name: svc.name, ok: false, latencyMs, error };
  }
}

async function main() {
  console.log(`\n${BOLD}Arthlogic — Health Check${RESET}`);
  console.log(`${'─'.repeat(70)}`);

  const results = await Promise.all(SERVICES.map((s) => checkHealth(s)));

  let allOk = true;
  for (const r of results) {
    const icon = r.ok ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`;
    const latency = r.latencyMs != null ? `${r.latencyMs}ms` : '?ms';
    const detail = r.error
      ? `${RED}${r.error}${RESET}`
      : r.ok
        ? `${GREEN}${r.status} OK${RESET} (${latency})`
        : `${YELLOW}${r.status ?? 'ERR'}${RESET} (${latency})`;

    console.log(`  ${icon}  ${r.name.padEnd(24)} ${detail}`);
    if (!r.ok) allOk = false;
  }

  console.log(`${'─'.repeat(70)}`);
  const passCount = results.filter((r) => r.ok).length;
  const total = results.length;

  if (allOk) {
    console.log(`${GREEN}${BOLD}All ${total} services healthy.${RESET}\n`);
  } else {
    console.log(`${RED}${BOLD}${passCount}/${total} healthy — ${total - passCount} failing.${RESET}`);
    console.log(`${YELLOW}Tip: run 'make up' and 'pnpm dev' to start services.${RESET}\n`);
    process.exit(1);
  }
}

void main();
