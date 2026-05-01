'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatPaise, formatDate } from '@/lib/utils';

interface Plan {
  id: string;
  name: string;
  description: string;
  amountPaise: string;
  intervalUnit: string;
  features: string[];
}

interface Subscription {
  id: string;
  status: string;
  currentStart: string | null;
  currentEnd: string | null;
  plan: Plan;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  status: string;
  totalAmountPaise: string;
  issuedAt: string;
}

export default function BillingPage() {
  const qc = useQueryClient();
  const { data: subData } = useQuery<{ subscriptions: Subscription[] }>({
    queryKey: ['subscriptions'],
    queryFn: () => api.get('/api/v1/billing/subscriptions'),
  });
  const { data: invoiceData } = useQuery<{ invoices: Invoice[] }>({
    queryKey: ['invoices'],
    queryFn: () => api.get('/api/v1/billing/invoices'),
  });

  const currentSub = subData?.subscriptions?.find(
    (s) => s.status === 'ACTIVE' || s.status === 'AUTHENTICATED',
  );

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
        <p className="text-gray-500 text-sm mt-1">Manage your subscription and view invoices.</p>
      </div>

      {/* Current subscription */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="font-semibold text-gray-900 mb-4">Current Plan</h2>
        {currentSub ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold text-gray-900">{currentSub.plan.name}</p>
              <p className="text-sm text-gray-500">{currentSub.plan.description}</p>
              {currentSub.currentEnd && (
                <p className="text-xs text-gray-400 mt-1">Renews {formatDate(currentSub.currentEnd)}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-gray-900">{formatPaise(currentSub.plan.amountPaise)}</p>
              <p className="text-xs text-gray-400">/{currentSub.plan.intervalUnit} + GST</p>
              <span className="inline-block mt-2 bg-green-100 text-green-700 text-xs font-medium px-2 py-0.5 rounded-full">
                {currentSub.status}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-700">No active subscription</p>
              <p className="text-sm text-gray-500">Upgrade to access algorithmic trading features.</p>
            </div>
            <a
              href="/billing/plans"
              className="bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2 rounded-lg"
            >
              View plans
            </a>
          </div>
        )}
      </div>

      {/* Invoices */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Invoices</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Invoice', 'Status', 'Amount', 'Date'].map((h) => (
                <th key={h} className="text-left text-xs font-medium text-gray-500 uppercase tracking-wide px-6 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(invoiceData?.invoices ?? []).map((inv) => (
              <tr key={inv.id} className="hover:bg-gray-50">
                <td className="px-6 py-3 font-mono text-xs text-gray-700">{inv.invoiceNumber}</td>
                <td className="px-6 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${inv.status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                    {inv.status}
                  </span>
                </td>
                <td className="px-6 py-3 font-medium text-gray-900">{formatPaise(inv.totalAmountPaise)}</td>
                <td className="px-6 py-3 text-gray-500 text-xs">{inv.issuedAt ? formatDate(inv.issuedAt) : '—'}</td>
              </tr>
            ))}
            {!invoiceData?.invoices?.length && (
              <tr><td colSpan={4} className="text-center text-gray-400 py-8">No invoices yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
