'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';

interface KillSwitch {
  id: string;
  switch_type: string;
  target_id: string | null;
  enabled: boolean;
  reason: string;
  requested_by: string;
  confirmed_by: string;
  created_at: string;
}

export default function AdminRiskPage() {
  const qc = useQueryClient();
  const [confirmingAdmin, setConfirmingAdmin] = useState('');
  const [reason, setReason] = useState('');

  const { data } = useQuery<{ killSwitches: KillSwitch[] }>({
    queryKey: ['admin-kill-switches'],
    queryFn: () => api.get('/api/v1/admin/kill-switches'),
    refetchInterval: 10_000,
  });

  const killMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      api.post('/api/v1/admin/kill-switches/global', { enabled, reason, confirmedBy: confirmingAdmin }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-kill-switches'] });
      setReason('');
      setConfirmingAdmin('');
    },
  });

  const latestGlobal = data?.killSwitches?.find((k) => k.switch_type === 'GLOBAL');
  const isGlobalEnabled = latestGlobal?.enabled ?? false;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white mb-2">Risk &amp; Kill Switch</h1>
      <p className="text-gray-400 text-sm mb-8">4-eyes control: two admins must participate to toggle the global kill switch.</p>

      {/* Global Kill Switch */}
      <div className={`rounded-xl border-2 p-6 mb-8 ${isGlobalEnabled ? 'bg-red-950/30 border-red-500' : 'bg-gray-900 border-gray-700'}`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-white text-lg">Global Kill Switch</h2>
            <p className="text-sm text-gray-400">Immediately halts all new order submissions platform-wide.</p>
          </div>
          <span className={`text-sm font-bold px-3 py-1 rounded-full ${isGlobalEnabled ? 'bg-red-500 text-white' : 'bg-green-900 text-green-300'}`}>
            {isGlobalEnabled ? '🔴 ACTIVE — Trading HALTED' : '🟢 Normal — Trading enabled'}
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Reason</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-gray-100 rounded-lg px-3 py-2 text-sm"
              placeholder="e.g. SEBI circuit breaker triggered"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Confirmed by (different admin ID)</label>
            <input
              value={confirmingAdmin}
              onChange={(e) => setConfirmingAdmin(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-gray-100 rounded-lg px-3 py-2 text-sm font-mono"
              placeholder="UUID of second admin"
            />
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => killMutation.mutate(true)}
            disabled={killMutation.isPending || !reason || !confirmingAdmin || isGlobalEnabled}
            className="bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold px-5 py-2 rounded-lg text-sm"
          >
            HALT all trading
          </button>
          <button
            onClick={() => killMutation.mutate(false)}
            disabled={killMutation.isPending || !reason || !confirmingAdmin || !isGlobalEnabled}
            className="bg-green-700 hover:bg-green-600 disabled:opacity-40 text-white font-semibold px-5 py-2 rounded-lg text-sm"
          >
            Resume trading
          </button>
        </div>
      </div>

      {/* Kill switch history */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800">
          <h2 className="font-semibold text-white">Kill Switch History</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-gray-800">
            <tr>
              {['Type', 'Enabled', 'Reason', 'Requested by', 'Confirmed by', 'Time'].map((h) => (
                <th key={h} className="text-left text-xs text-gray-500 uppercase tracking-wide px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {(data?.killSwitches ?? []).map((k) => (
              <tr key={k.id} className="hover:bg-gray-800/50">
                <td className="px-4 py-3 text-gray-300">{k.switch_type}</td>
                <td className={`px-4 py-3 font-medium ${k.enabled ? 'text-red-400' : 'text-green-400'}`}>{k.enabled ? 'HALT' : 'RESUME'}</td>
                <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{k.reason}</td>
                <td className="px-4 py-3 text-gray-500 font-mono text-xs">{k.requested_by?.slice(0, 8)}…</td>
                <td className="px-4 py-3 text-gray-500 font-mono text-xs">{k.confirmed_by?.slice(0, 8)}…</td>
                <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(k.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
