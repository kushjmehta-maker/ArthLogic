'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate, formatPaise } from '@/lib/utils';
import Link from 'next/link';

interface Order {
  id: string;
  tradingSymbol: string;
  exchange: string;
  transactionType: string;
  orderType: string;
  product: string;
  quantity: number;
  pricePaise: string | null;
  status: string;
  createdAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  FILLED: 'bg-green-100 text-green-700',
  OPEN: 'bg-blue-100 text-blue-700',
  PARTIAL_FILL: 'bg-yellow-100 text-yellow-700',
  PENDING: 'bg-gray-100 text-gray-600',
  CANCELLED: 'bg-gray-100 text-gray-500',
  REJECTED: 'bg-red-100 text-red-700',
};

export default function OrdersPage() {
  const [filter, setFilter] = useState<string>('ALL');

  const { data, isLoading } = useQuery<{ orders: Order[] }>({
    queryKey: ['orders', filter],
    queryFn: () => api.get(`/api/v1/orders${filter !== 'ALL' ? `?status=${filter}` : ''}`),
  });

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <p className="text-gray-500 text-sm mt-1">All your trade orders and their current status.</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6">
        {['ALL', 'OPEN', 'FILLED', 'CANCELLED', 'REJECTED'].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${filter === s ? 'bg-brand-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-brand-300'}`}
          >
            {s}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Symbol', 'Type', 'Product', 'Qty', 'Price', 'Status', 'Time', ''].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-gray-500 uppercase tracking-wide px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.orders ?? []).map((o) => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{o.tradingSymbol}</td>
                  <td className="px-4 py-3">
                    <span className={`font-medium ${o.transactionType === 'BUY' ? 'text-green-600' : 'text-red-600'}`}>
                      {o.transactionType}
                    </span>
                    <span className="text-gray-400 ml-1 text-xs">{o.orderType}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{o.product}</td>
                  <td className="px-4 py-3 text-gray-900">{o.quantity}</td>
                  <td className="px-4 py-3 text-gray-900">{o.pricePaise ? formatPaise(o.pricePaise) : 'MKT'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[o.status] ?? 'bg-gray-100 text-gray-600'}`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/orders/${o.id}`} className="text-brand-600 hover:underline text-xs">View</Link>
                  </td>
                </tr>
              ))}
              {!data?.orders?.length && (
                <tr><td colSpan={8} className="text-center text-gray-400 py-12">No orders found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
