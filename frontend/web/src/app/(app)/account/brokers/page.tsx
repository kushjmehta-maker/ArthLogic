'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface BrokerAccount {
  id: string;
  brokerName: string;
  clientId: string;
  displayName: string;
  isActive: boolean;
  tokenExpiresAt: string | null;
}

export default function BrokersPage() {
  const { data, refetch } = useQuery<{ accounts: BrokerAccount[] }>({
    queryKey: ['broker-accounts'],
    queryFn: () => api.get('/api/v1/users/me/broker-accounts'),
  });

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ brokerName: 'ZERODHA', clientId: '', apiKey: '', apiSecret: '' });

  const addMutation = useMutation({
    mutationFn: () => api.post('/api/v1/users/me/broker-accounts', form),
    onSuccess: () => { void refetch(); setShowAdd(false); setForm({ brokerName: 'ZERODHA', clientId: '', apiKey: '', apiSecret: '' }); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/users/me/broker-accounts/${id}`),
    onSuccess: () => void refetch(),
  });

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Broker Accounts</h1>
          <p className="text-gray-500 text-sm mt-1">Connect your broker API credentials for live trading.</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="bg-brand-600 hover:bg-brand-700 text-white font-medium px-4 py-2 rounded-lg text-sm"
        >
          + Add broker
        </button>
      </div>

      <div className="space-y-3">
        {(data?.accounts ?? []).map((acc) => (
          <div key={acc.id} className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">{acc.brokerName}</p>
              <p className="text-sm text-gray-500">Client ID: {acc.clientId}</p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className={`w-1.5 h-1.5 rounded-full ${acc.isActive ? 'bg-green-500' : 'bg-gray-400'}`} />
                <span className="text-xs text-gray-500">{acc.isActive ? 'Active' : 'Inactive'}</span>
              </div>
            </div>
            <button
              onClick={() => { if (confirm('Remove this broker account?')) deleteMutation.mutate(acc.id); }}
              className="text-xs text-red-500 hover:text-red-700"
            >
              Remove
            </button>
          </div>
        ))}

        {!data?.accounts?.length && !showAdd && (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
            <p className="text-gray-500 text-sm">No broker accounts connected.</p>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="bg-white rounded-xl border border-brand-200 p-6 mt-4">
          <h3 className="font-semibold text-gray-900 mb-4">Add Broker Account</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Broker</label>
              <select
                value={form.brokerName}
                onChange={(e) => setForm({ ...form, brokerName: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
              >
                <option value="ZERODHA">Zerodha (Kite)</option>
              </select>
            </div>
            {[
              { label: 'Client ID', key: 'clientId' as const },
              { label: 'API Key', key: 'apiKey' as const },
              { label: 'API Secret', key: 'apiSecret' as const },
            ].map(({ label, key }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                <input
                  type={key === 'apiSecret' ? 'password' : 'text'}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <button onClick={() => setShowAdd(false)} className="text-sm text-gray-600 px-4 py-2">Cancel</button>
            <button
              onClick={() => addMutation.mutate()}
              disabled={addMutation.isPending}
              className="bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {addMutation.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
