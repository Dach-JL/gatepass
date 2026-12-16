import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  staffApi,
  type CheckInHistoryItem,
  type StaffAssignedEvent,
} from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface ScanHistoryScreenProps {
  event: StaffAssignedEvent;
  onBack: () => void;
}

export function ScanHistoryScreen({ event, onBack }: ScanHistoryScreenProps) {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<CheckInHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await staffApi.listCheckIns(accessToken, event.id);
        setItems(res.data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load scan history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [accessToken, event.id],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Scan History · {event.title}
        </Text>
        <View style={styles.navSpacer} />
      </View>

      {loading ? (
        <LoadingState message="Loading check-in history..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No check-ins recorded yet"
          subtitle="Verified ticket scans for this event will appear here."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.indigo}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.ref}>{item.ticket.publicReference}</Text>
                <StatusBadge label={item.result} tone="success" />
              </View>
              <Text style={styles.ticketType}>{item.ticket.ticketType.name}</Text>
              <Text style={styles.meta}>
                Scanned by {item.staff.displayName} · {formatEventDate(item.checkedInAt)}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 15, fontWeight: '600', color: colors.indigo },
  navTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.navy, textAlign: 'center' },
  navSpacer: { width: 48 },
  list: { padding: spacing.lg, gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontSize: 14, fontWeight: '800', color: colors.indigo },
  ticketType: { fontSize: 14, fontWeight: '600', color: colors.navy, marginTop: 4 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
});
