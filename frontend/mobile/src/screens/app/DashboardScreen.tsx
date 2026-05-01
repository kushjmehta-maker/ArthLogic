import { useQuery } from '@tanstack/react-query';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';
import { formatPaise, formatPercent, BRAND_COLOR, pnlColor } from '../../lib/utils';

interface PnlData {
  totalRealisedPnlPaise: string;
  totalUnrealisedPnlPaise: string;
  period: string;
}

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: pnl, isRefetching, refetch } = useQuery<PnlData>({
    queryKey: ['pnl-today'],
    queryFn: () => api.get('/api/v1/portfolio/pnl?period=today'),
    refetchInterval: 30_000,
  });

  const realisedPaise = pnl?.totalRealisedPnlPaise ?? '0';
  const unrealisedPaise = pnl?.totalUnrealisedPnlPaise ?? '0';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
    >
      {/* Greeting */}
      <Text style={styles.greeting}>Good morning, {user?.fullName?.split(' ')[0]} 👋</Text>

      {/* P&L Cards */}
      <View style={styles.cardRow}>
        <PnLCard label="Realised P&L" paise={realisedPaise} />
        <PnLCard label="Unrealised P&L" paise={unrealisedPaise} />
      </View>

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {[
          { label: 'Portfolio', icon: '📊', route: '/(tabs)/portfolio' },
          { label: 'Orders', icon: '📋', route: '/(tabs)/orders' },
          { label: 'Strategies', icon: '⚡', route: '/(tabs)/strategies' },
          { label: 'Account', icon: '⚙️', route: '/(tabs)/account' },
        ].map((a) => (
          <TouchableOpacity
            key={a.label}
            style={styles.actionCard}
            onPress={() => router.push(a.route as never)}
          >
            <Text style={styles.actionIcon}>{a.icon}</Text>
            <Text style={styles.actionLabel}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

function PnLCard({ label, paise }: { label: string; paise: string }) {
  const color = pnlColor(paise);
  return (
    <View style={styles.pnlCard}>
      <Text style={styles.pnlLabel}>{label}</Text>
      <Text style={[styles.pnlValue, { color }]}>{formatPaise(paise)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 20 },
  greeting: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 20 },
  cardRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  pnlCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14,
    padding: 16, borderWidth: 1, borderColor: '#e5e7eb',
  },
  pnlLabel: { fontSize: 11, color: '#6b7280', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  pnlValue: { fontSize: 20, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 14 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  actionCard: {
    width: '46%', backgroundColor: '#fff', borderRadius: 14, padding: 20,
    alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb',
  },
  actionIcon: { fontSize: 28, marginBottom: 8 },
  actionLabel: { fontSize: 13, fontWeight: '600', color: '#374151' },
});
