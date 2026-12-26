import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { notificationsApi, type NotificationItem } from '../../api/endpoints';
import { ListRowsSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatEventDate, spacing } from '../../theme/tokens';

interface NotificationsScreenProps {
  onBack: () => void;
}

export function NotificationsScreen({ onBack }: NotificationsScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = 'notifications:mine';
  const [items, setItems] = useState<NotificationItem[]>(
    () => queryCache.get<NotificationItem[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) return;
      const cached = queryCache.get<NotificationItem[]>(cacheKey);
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
        const res = await notificationsApi.listMine(accessToken);
        queryCache.set(cacheKey, res.data);
        setItems(res.data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load notifications.');
        }
      } finally {
        setLoading(false);
        setSyncing(false);
        setRefreshing(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const handleMarkRead = async (id: string) => {
    if (!accessToken) return;
    const prev = items;
    const next = items.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
    // Update immediately first, then sync with server
    setItems(next);
    queryCache.set(cacheKey, next);
    try {
      await notificationsApi.markRead(accessToken, id);
    } catch {
      setItems(prev);
      queryCache.set(cacheKey, prev);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text style={styles.navTitle}>Notifications</Text>
        <View style={styles.navSpacer}>{syncing ? <SyncingPill /> : null}</View>
      </View>

      {loading && items.length === 0 ? (
        <ListRowsSkeleton rows={5} />
      ) : error && items.length === 0 ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          subtitle="Reservation confirmations and event updates appear here."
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
            <Pressable
              onPress={() => !item.readAt && void handleMarkRead(item.id)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{item.title}</Text>
                {!item.readAt ? <View style={styles.dot} /> : null}
              </View>
              <Text style={styles.body}>{item.body}</Text>
              <Text style={styles.date}>{formatEventDate(item.createdAt)}</Text>
            </Pressable>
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
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  row: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: 5,
  },
  pressed: { opacity: 0.72 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    fontFamily: fonts.serifRegular,
    fontSize: 20,
    color: colors.ivory,
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.gold,
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedSage,
  },
  date: {
    fontSize: 12,
    color: colors.gold,
    marginTop: 2,
  },
});
