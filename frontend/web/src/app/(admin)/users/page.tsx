'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import Link from 'next/link';

interface User {
  id: string;
  email: string;
  full_name: string;
  status: string;
  role: string;
  kyc_status: string;
  created_at: string;
  subscription_status: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'text-green-400',
  SUSPENDED: 'text-yellow-400',
  CLOSED: 'text-red-400',
  PENDING_VERIFICATION: 'text-gray-400',
};

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const qc = useQueryClient();

  const { data } = useQuery<{ users: User[]; total: number }>({
    queryKey: ['admin-users', search, statusFilter],
    queryFn: () => api.get(`/api/v1/admin/users?search=${search}&status=${statusFilter}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status, reason }: { userId: string; status: string; reason: string }) =>
      api.patch(`/api/v1/admin/users/${userId}/status`, { status, reason }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white mb-6">Users <span className="text-gray-500 text-lg font-normal">({data?.total ?? 0})</span></h1>

      <div className="flex gap-3 mb-6">
        <input
          type="text"
          placeholder="Search by email or name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-gray-800 border border-gray-700 text-gray-100 rounded-lg px-3 py-2 text-sm w-72 focus:outline-none focus:ring-2 focus:ring-brand-500 placeholder-gray-500"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-gray-800 border border-gray-700 text-gray-100 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="PENDING_VERIFICATION">Pending</option>
        </select>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-800">
            <tr>
              {['Name', 'Email', 'Status', 'Role', 'KYC', 'Subscription', 'Joined', 'Actions'].map((h) => (
                <th key={h} className="text-left text-xs text-gray-500 uppercase tracking-wide px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {(data?.users ?? []).map((u) => (
              <tr key={u.id} className="hover:bg-gray-800/50">
                <td className="px-4 py-3 text-white font-medium">
                  <Link href={`/admin/users/${u.id}`} className="hover:text-brand-400">{u.full_name}</Link>
                </td>
                <td className="px-4 py-3 text-gray-300">{u.email}</td>
                <td className={`px-4 py-3 font-medium text-xs ${STATUS_COLORS[u.status]}`}>{u.status}</td>
                <td className="px-4 py-3 text-gray-400 text-xs">{u.role}</td>
                <td className="px-4 py-3 text-gray-400 text-xs">{u.kyc_status}</td>
                <td className="px-4 py-3 text-gray-400 text-xs">{u.subscription_status ?? '—'}</td>
                <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(u.created_at)}</td>
                <td className="px-4 py-3">
                  {u.status === 'ACTIVE' ? (
                    <button
                      onClick={() => {
                        const reason = prompt('Reason for suspension:');
                        if (reason) statusMutation.mutate({ userId: u.id, status: 'SUSPENDED', reason });
                      }}
                      className="text-xs text-yellow-400 hover:text-yellow-300"
                    >
                      Suspend
                    </button>
                  ) : u.status === 'SUSPENDED' ? (
                    <button
                      onClick={() => statusMutation.mutate({ userId: u.id, status: 'ACTIVE', reason: 'Admin reactivation' })}
                      className="text-xs text-green-400 hover:text-green-300"
                    >
                      Activate
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
