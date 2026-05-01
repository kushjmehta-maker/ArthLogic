'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/utils';

interface Position {
  id: string;
  tradingSymbol: string;
  exchange: string;
  product: string;
  quantity: number;
  avgCostPaise: string;
  lastPricePaise: string;
  unrealisedPnlPaise: string;
}

interface Holding {
  id: string;
  tradingSymbol: string;
  isin: string;
  exchange: string;
  quantity: number;
  avgCostPaise: string;
  lastPricePaise: string;
  unrealisedPnlPaise: string;
}

export default function PortfolioPage() {
  const { data: posData } = useQuery<{ positions: Position[] }>({
    queryKey: ['positions'],
    queryFn: () => api.get('/api/v1/portfolio/positions'),
  });

  const { data: holdData } = useQuery<{ holdings: Holding[] }>({
    queryKey: ['holdings'],
    queryFn: () => api.get('/api/v1/portfolio/holdings'),
  });

  const { data: pnlData } = useQuery<{
    period: string;
    totalRealisedPnlPaise: string;
    totalUnrealisedPnlPaise: string;
  }>({
    queryKey: ['pnl', 'today'],
    queryFn: () => api.get('/api/v1/portfolio/pnl?period=today'),
  });

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Portfolio</h1>
        <p className="text-gray-500 text-sm mt-1">Positions, holdings, and P&L breakdown.</p>
      </div>

      {/* P&L Summary */}
      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Today&apos;s Realised P&L</p>
          <p className={`text-2xl font-bold ${BigInt(pnlData?.totalRealisedPnlPaise ?? '0') >= 0n ? 'text-green-600' : 'text-red-600'}`}>
            {formatPaise(pnlData?.totalRealisedPnlPaise ?? '0')}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Unrealised P&L</p>
          <p className={`text-2xl font-bold ${BigInt(pnlData?.totalUnrealisedPnlPaise ?? '0') >= 0n ? 'text-green-600' : 'text-red-600'}`}>
            {formatPaise(pnlData?.totalUnrealisedPnlPaise ?? '0')}
          </p>
        </div>
      </div>

      {/* Positions */}
      <Section title="Open Positions" count={posData?.positions?.length ?? 0}>
        <Table
          headers={['Symbol', 'Exchange', 'Product', 'Qty', 'Avg Cost', 'LTP', 'P&L']}
          rows={(posData?.positions ?? []).map((p) => [
            p.tradingSymbol,
            p.exchange,
            p.product,
            String(p.quantity),
            formatPaise(p.avgCostPaise),
            formatPaise(p.lastPricePaise),
            <PnLCell key={p.id} paise={p.unrealisedPnlPaise} />,
          ])}
        />
      </Section>

      {/* Holdings */}
      <Section title="Holdings (Delivery)" count={holdData?.holdings?.length ?? 0}>
        <Table
          headers={['Symbol', 'ISIN', 'Exchange', 'Qty', 'Avg Cost', 'LTP', 'P&L']}
          rows={(holdData?.holdings ?? []).map((h) => [
            h.tradingSymbol,
            h.isin ?? '—',
            h.exchange,
            String(h.quantity),
            formatPaise(h.avgCostPaise),
            formatPaise(h.lastPricePaise),
            <PnLCell key={h.id} paise={h.unrealisedPnlPaise} />,
          ])}
        />
      </Section>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">{title} <span className="text-sm font-normal text-gray-400">({count})</span></h2>
      {count === 0 ? (
        <p className="text-sm text-gray-400 bg-white rounded-xl border border-gray-200 p-6 text-center">No data</p>
      ) : children}
    </div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: (string | React.ReactNode)[][] }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>{headers.map((h) => <th key={h} className="text-left text-xs font-medium text-gray-500 uppercase tracking-wide px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-gray-50">
              {row.map((cell, j) => <td key={j} className="px-4 py-3 text-gray-900">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PnLCell({ paise }: { paise: string }) {
  const val = BigInt(paise ?? '0');
  return <span className={val >= 0n ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>{formatPaise(paise)}</span>;
}
