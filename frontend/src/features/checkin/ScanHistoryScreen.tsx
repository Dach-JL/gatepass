import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  staffApi,
  type CheckInHistoryItem,
  type StaffAssignedEvent,
} from '../../api/endpoints';
import { ListRowsSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatEventDate, spacing } from '../../theme/tokens';

interface ScanHistoryScreenProps {
  event: StaffAssignedEvent;
  onBack: () => void;
}

export function ScanHistoryScreen({ event, onBack }: ScanHistoryScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = `staff:checkins:${event.id}`;
  const [items, setItems] = useState<CheckInHistoryItem[]>(
    () => queryCache.get<CheckInHistoryItem[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) return;
      const cached = queryCache.get<CheckInHistoryItem[]>(cacheKey);
      if (isRefresh) setRefreshing(true);
      else if (cached) {
        setItems(cached);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await staffApi.listCheckIns(accessToken, event.id);
        queryCache.set(cacheKey, res.data);
        setItems(res.data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load scan history.');
        }
      } finally {
        setLoading(false);
        setSyncing(false);
        setRefreshing(false);
      }
    },
    [accessToken, cacheKey, event.id],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Scan history
        </Text>
        <View style={styles.navSpacer}>{syncing ? <SyncingPill /> : null}</View>
      </View>

      <Text style={styles.eventSub}>{event.title}</Text>

      {loading && items.length === 0 ? (
        <ListRowsSkeleton rows={5} />
      ) : error && items.length === 0 ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No check-ins yet"
          subtitle="Verified ticket scans for this door will appear here."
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
              tintColor={colors.gold}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Text style={styles.ref}>{item.ticket.publicReference}</Text>
                <Text style={styles.ticketType}>{item.ticket.ticketType.name}</Text>
                <Text style={styles.meta}>
                  {item.staff.displayName} · {formatEventDate(item.checkedInAt)}
                </Text>
              </View>
              <StatusBadge label={item.result} tone="success" />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backArrow: { fontSize: 22, color: colors.gold },
  navTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 24,
    color: colors.ivory,
  },
  navSpacer: { width: 32, alignItems: 'flex-end' },
  eventSub: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    fontSize: 13,
    color: colors.gold,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  rowLeft: { flex: 1, gap: 3 },
  ref: {
    fontFamily: fonts.serifMedium,
    fontSize: 20,
    color: colors.ivory,
  },
  ticketType: {
    fontSize: 13,
    color: colors.gold,
    fontWeight: '600',
  },
  meta: {
    fontSize: 12,
    color: colors.mutedSage,
  },
});
