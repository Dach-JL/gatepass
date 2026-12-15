import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { notificationsApi, type NotificationItem } from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface NotificationsScreenProps {
  onBack: () => void;
}

export function NotificationsScreen({ onBack }: NotificationsScreenProps) {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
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
        const res = await notificationsApi.listMine(accessToken);
        setItems(res.data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load notifications.');
      } finally {
        setLoading(false);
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
    try {
      await notificationsApi.markRead(accessToken, id);
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
    } catch {
      // Ignore transient mark-read failure
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle}>Notifications</Text>
        <View style={styles.navSpacer} />
      </View>

      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          subtitle="Booking confirmations and event status updates appear here."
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
            <Pressable
              onPress={() => !item.readAt && void handleMarkRead(item.id)}
              style={[styles.card, !item.readAt && styles.unreadCard]}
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
  navTitle: { fontSize: 16, fontWeight: '700', color: colors.navy },
  navSpacer: { width: 56 },
  list: { padding: spacing.lg, gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unreadCard: { borderColor: colors.indigo, backgroundColor: '#F5F7FF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: colors.navy },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.indigo },
  body: { fontSize: 13, color: colors.navy, marginTop: 4, lineHeight: 19 },
  date: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs },
});
