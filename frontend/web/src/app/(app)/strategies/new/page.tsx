'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

const STRATEGY_TEMPLATES = [
  {
    id: 'nifty50_momentum',
    name: 'Nifty 50 Momentum',
    type: 'TREND_FOLLOWING',
    description: 'Weekly rebalancing of top Nifty 50 stocks by 20-day momentum score. Suitable for CNC delivery.',
    riskLevel: 'MODERATE',
    exchange: 'NSE',
    product: 'CNC',
    timeframe: 'Weekly',
  },
  {
    id: 'bollinger_intraday',
    name: 'Bollinger Band Intraday',
    type: 'MEAN_REVERSION',
    description: 'Intraday mean-reversion on 5-min Bollinger Band breakouts. Auto square-off at 15:15 IST.',
    riskLevel: 'AGGRESSIVE',
    exchange: 'NSE',
    product: 'MIS',
    timeframe: 'Intraday',
  },
];

const RISK_COLORS: Record<string, string> = {
  CONSERVATIVE: 'bg-green-100 text-green-700',
  MODERATE: 'bg-yellow-100 text-yellow-700',
  AGGRESSIVE: 'bg-red-100 text-red-700',
};

export default function NewStrategyPage() {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [config, setConfig] = useState({ maxCapitalPaise: '', universeSize: '10' });

  const deployMutation = useMutation({
    mutationFn: (templateId: string) =>
      api.post('/api/v1/strategies/deploy', {
        templateId,
        config: {
          maxCapitalPaise: BigInt(parseFloat(config.maxCapitalPaise) * 100).toString(),
          universeSize: parseInt(config.universeSize),
        },
      }),
    onSuccess: (data: unknown) => {
      router.push(`/strategies/${(data as { id: string }).id}`);
    },
  });

  return (
    <div className="p-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Deploy a Strategy</h1>
        <p className="text-gray-500 text-sm mt-1">Choose a pre-built strategy template to get started.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-8">
        {STRATEGY_TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelected(t.id)}
            className={`text-left bg-white rounded-xl border-2 p-6 transition-all ${selected === t.id ? 'border-brand-500 shadow-md shadow-brand-100' : 'border-gray-200 hover:border-brand-300'}`}
          >
            <div className="flex items-start justify-between mb-2">
              <h3 className="font-semibold text-gray-900">{t.name}</h3>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${RISK_COLORS[t.riskLevel]}`}>{t.riskLevel}</span>
            </div>
            <p className="text-xs text-gray-500 mb-3 font-medium">{t.type} · {t.exchange} · {t.product} · {t.timeframe}</p>
            <p className="text-sm text-gray-600">{t.description}</p>
          </button>
        ))}
      </div>

      {selected && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Configure Strategy</h3>
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Capital (₹)</label>
              <input
                type="number"
                step="1000"
                min="10000"
                placeholder="100000"
                value={config.maxCapitalPaise}
                onChange={(e) => setConfig({ ...config, maxCapitalPaise: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Universe Size (stocks)</label>
              <input
                type="number"
                min="5"
                max="50"
                value={config.universeSize}
                onChange={(e) => setConfig({ ...config, universeSize: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => setSelected(null)} className="text-sm text-gray-600 px-4 py-2">Cancel</button>
            <button
              onClick={() => deployMutation.mutate(selected)}
              disabled={deployMutation.isPending || !config.maxCapitalPaise}
              className="bg-brand-600 text-white text-sm font-medium px-5 py-2 rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {deployMutation.isPending ? 'Deploying…' : 'Deploy strategy'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
