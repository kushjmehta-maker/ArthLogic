import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { api } from '../../lib/api';
import { formatPaise, formatDate, BRAND_COLOR } from '../../lib/utils';

interface Order {
  id: string;
  tradingSymbol: string;
  transactionType: string;
  orderType: string;
  product: string;
  quantity: number;
  pricePaise: string | null;
  status: string;
  createdAt: string;
}

const FILTERS = ['ALL', 'OPEN', 'FILLED', 'CANCELLED', 'REJECTED'] as const;
const STATUS_COLORS: Record<string, string> = {
  FILLED: '#16a34a',
  OPEN: '#2563eb',
  PARTIAL_FILL: '#d97706',
  PENDING: '#6b7280',
  CANCELLED: '#9ca3af',
  REJECTED: '#dc2626',
};

export default function OrdersScreen() {
  const [filter, setFilter] = useState<string>('ALL');

  const { data, isRefetching, refetch } = useQuery<{ orders: Order[] }>({
    queryKey: ['orders', filter],
    queryFn: () => api.get(`/api/v1/orders${filter !== 'ALL' ? `?status=${filter}` : ''}`),
  });

  return (
    <View style={styles.container}>
      {/* Filter chips */}
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.chip, filter === f && styles.chipActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={data?.orders ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <View style={styles.orderCard}>
            <View style={styles.orderHeader}>
              <Text style={styles.symbol}>{item.tradingSymbol}</Text>
              <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status] + '20' }]}>
                <Text style={[styles.statusText, { color: STATUS_COLORS[item.status] }]}>{item.status}</Text>
              </View>
            </View>
            <View style={styles.orderMeta}>
              <Text style={[styles.txType, { color: item.transactionType === 'BUY' ? '#16a34a' : '#dc2626' }]}>
                {item.transactionType}
              </Text>
              <Text style={styles.metaText}>  ·  {item.orderType}  ·  {item.product}</Text>
            </View>
            <View style={styles.orderFooter}>
              <Text style={styles.footerText}>Qty: {item.quantity}</Text>
              <Text style={styles.footerText}>
                {item.pricePaise ? formatPaise(item.pricePaise) : 'Market'}
              </Text>
              <Text style={styles.footerDate}>{formatDate(item.createdAt)}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No orders found</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  filters: {
    flexDirection: 'row', padding: 12, gap: 8,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 20, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: BRAND_COLOR, borderColor: BRAND_COLOR },
  chipText: { fontSize: 12, fontWeight: '600', color: '#6b7280' },
  chipTextActive: { color: '#fff' },
  list: { padding: 12, paddingBottom: 40 },
  separator: { height: 8 },
  orderCard: {
    backgroundColor: '#fff', borderRadius: 12,
    padding: 14, borderWidth: 1, borderColor: '#e5e7eb',
  },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  symbol: { fontSize: 16, fontWeight: '700', color: '#111827' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontSize: 11, fontWeight: '700' },
  orderMeta: { flexDirection: 'row', marginBottom: 8 },
  txType: { fontSize: 13, fontWeight: '700' },
  metaText: { fontSize: 13, color: '#6b7280' },
  orderFooter: { flexDirection: 'row', gap: 12 },
  footerText: { fontSize: 12, color: '#374151', fontWeight: '500' },
  footerDate: { fontSize: 11, color: '#9ca3af', marginLeft: 'auto' },
  emptyText: { textAlign: 'center', color: '#9ca3af', marginTop: 60, fontSize: 14 },
});
