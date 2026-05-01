'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import Link from 'next/link';

interface Strategy {
  id: string;
  name: string;
  description: string;
  type: string;
  status: string;
  lastRunAt: string | null;
  totalReturnPercent: number | null;
}

export default function StrategiesPage() {
  const { data, isLoading } = useQuery<{ strategies: Strategy[] }>({
    queryKey: ['strategies'],
    queryFn: () => api.get('/api/v1/strategies'),
  });

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Strategies</h1>
          <p className="text-gray-500 text-sm mt-1">Deploy and manage your algorithmic trading strategies.</p>
        </div>
        <Link
          href="/strategies/new"
          className="bg-brand-600 hover:bg-brand-700 text-white font-medium px-4 py-2 rounded-lg text-sm transition-colors"
        >
          + New strategy
        </Link>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : !data?.strategies?.length ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-200">
          <p className="text-4xl mb-4">⚡</p>
          <h3 className="font-semibold text-gray-900 mb-2">No strategies yet</h3>
          <p className="text-gray-500 text-sm mb-6">Deploy your first algorithmic trading strategy to get started.</p>
          <Link href="/strategies/new" className="bg-brand-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-700">
            Browse strategies
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.strategies.map((s) => (
            <Link
              key={s.id}
              href={`/strategies/${s.id}`}
              className="bg-white rounded-xl border border-gray-200 p-6 hover:border-brand-300 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{s.name}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{s.type}</p>
                </div>
                <StatusBadge status={s.status} />
              </div>
              <p className="text-sm text-gray-600 mb-4 line-clamp-2">{s.description}</p>
              {s.totalReturnPercent !== null && (
                <p className={`text-sm font-semibold ${s.totalReturnPercent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {s.totalReturnPercent >= 0 ? '+' : ''}{s.totalReturnPercent.toFixed(2)}% return
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    ACTIVE: 'bg-green-100 text-green-700',
    PAUSED: 'bg-yellow-100 text-yellow-700',
    INACTIVE: 'bg-gray-100 text-gray-600',
    ERROR: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${map[status] ?? 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}
