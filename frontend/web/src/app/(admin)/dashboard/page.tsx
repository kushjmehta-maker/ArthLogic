'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';

interface Stats {
  users: { total: string; active: string; new_7d: string };
  orders: { total: string; filled: string; today: string };
  revenue: { total_paise: string; last_30d_paise: string };
}

export default function AdminDashboard() {
  const { data } = useQuery<Stats>({
    queryKey: ['admin-stats'],
    queryFn: () => api.get('/api/v1/admin/stats'),
    refetchInterval: 30_000,
  });

  const cards = [
    { label: 'Total Users', value: data?.users.total ?? '—', sub: `+${data?.users.new_7d ?? 0} this week` },
    { label: 'Active Users', value: data?.users.active ?? '—' },
    { label: 'Total Orders', value: data?.orders.total ?? '—', sub: `${data?.orders.today ?? 0} today` },
    { label: 'Filled Orders', value: data?.orders.filled ?? '—' },
    { label: 'Total Revenue', value: data ? formatPaise(data.revenue.total_paise) : '—' },
    { label: 'Last 30d Revenue', value: data ? formatPaise(data.revenue.last_30d_paise) : '—' },
  ];

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white mb-2">Platform Overview</h1>
      <p className="text-gray-400 text-sm mb-8">Real-time metrics across all services.</p>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{c.label}</p>
            <p className="text-2xl font-bold text-white">{c.value}</p>
            {c.sub && <p className="text-xs text-gray-500 mt-1">{c.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
