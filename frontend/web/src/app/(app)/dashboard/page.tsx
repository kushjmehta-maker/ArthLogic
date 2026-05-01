'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatPaise, formatPercent } from '@/lib/utils';
import { useAuthStore } from '@/lib/auth';
import Link from 'next/link';

interface DashboardStats {
  totalCapitalPaise: string;
  todayPnlPaise: string;
  todayPnlPercent: number;
  activeStrategies: number;
  openOrders: number;
  riskScore: number;
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { data: stats } = useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: () => api.get('/api/v1/portfolio/pnl?period=today').then((r: unknown) => r as DashboardStats),
  });

  const pnl = BigInt(stats?.todayPnlPaise ?? '0');
  const pnlPositive = pnl >= 0n;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Good morning, {user?.fullName?.split(' ')[0]} 👋</h1>
        <p className="text-gray-500 text-sm mt-1">Here&apos;s what&apos;s happening with your portfolio today.</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Today's P&L"
          value={formatPaise(stats?.todayPnlPaise ?? '0')}
          sub={stats?.todayPnlPercent !== undefined ? formatPercent(stats.todayPnlPercent) : ''}
          positive={pnlPositive}
        />
        <StatCard label="Active Strategies" value={String(stats?.activeStrategies ?? 0)} />
        <StatCard label="Open Orders" value={String(stats?.openOrders ?? 0)} />
        <StatCard label="Risk Score" value={`${stats?.riskScore ?? 0}/100`} sub="Moderate" />
      </div>

      {/* Quick actions */}
      <div className="grid md:grid-cols-3 gap-4">
        <QuickActionCard
          title="Deploy a strategy"
          desc="Choose from pre-built strategies or create your own."
          href="/strategies/new"
          cta="Browse strategies"
        />
        <QuickActionCard
          title="View portfolio"
          desc="Check your current positions, holdings, and P&L breakdown."
          href="/portfolio"
          cta="View portfolio"
        />
        <QuickActionCard
          title="Run a backtest"
          desc="Validate your strategy on historical data before going live."
          href="/strategies"
          cta="Select strategy"
        />
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, positive }: { label: string; value: string; sub?: string; positive?: boolean }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-2xl font-bold ${positive === false ? 'text-red-600' : positive === true ? 'text-green-600' : 'text-gray-900'}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function QuickActionCard({ title, desc, href, cta }: { title: string; desc: string; href: string; cta: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h3 className="font-semibold text-gray-900 mb-1">{title}</h3>
      <p className="text-sm text-gray-500 mb-4">{desc}</p>
      <Link href={href} className="text-sm font-medium text-brand-600 hover:text-brand-700">{cta} →</Link>
    </div>
  );
}
