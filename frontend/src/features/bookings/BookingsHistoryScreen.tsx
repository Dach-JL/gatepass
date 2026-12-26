import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { bookingsApi, type BookingDetail } from '../../api/endpoints';
import { ListRowsSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatMoney, formatShortDate, spacing } from '../../theme/tokens';

interface BookingsHistoryScreenProps {
  onSelectBooking: (bookingId: string) => void;
  onRequireAuth: () => void;
}

export function BookingsHistoryScreen({
  onSelectBooking,
  onRequireAuth,
}: BookingsHistoryScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = 'bookings:mine';
  const [bookings, setBookings] = useState<BookingDetail[]>(
    () => queryCache.get<BookingDetail[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => Boolean(accessToken) && !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) {
        setLoading(false);
        return;
      }
      const cached = queryCache.get<BookingDetail[]>(cacheKey);
      if (isRefresh) setRefreshing(true);
      else if (cached) {
        setBookings(cached);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await bookingsApi.listMine(accessToken);
        queryCache.set(cacheKey, res.data);
        setBookings(res.data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load bookings.');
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
    void loadBookings(false);
  }, [loadBookings]);

  if (!accessToken) {
    return (
      <EmptyState
        title="Sign in for reservations"
        subtitle="Track pending reservations, payment confirmations, and completed orders."
        actionLabel="Sign in"
        onAction={onRequireAuth}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.eyebrow}>GatePass</Text>
          {syncing ? <SyncingPill /> : null}
        </View>
        <Text style={styles.title}>Booking history</Text>
      </View>

      {loading && bookings.length === 0 ? (
        <ListRowsSkeleton rows={4} />
      ) : error && bookings.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadBookings(false)} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          subtitle="Reserve places from Discover to see your reservations here."
        />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadBookings(true)}
              tintColor={colors.gold}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelectBooking(item.id)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.eventTitle}>{item.event.title}</Text>
                <Text style={styles.meta}>
                  {formatShortDate(item.event.startsAt)} · {item.bookingReference}
                </Text>
                <Text style={styles.amount}>{formatMoney(item.totalMinor, item.currency)}</Text>
              </View>
              <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eyebrow: {
    fontFamily: fonts.serifMedium,
    fontSize: 16,
    color: colors.gold,
    marginBottom: 4,
  },
  title: {
    fontFamily: fonts.serifRegular,
    fontSize: 32,
    color: colors.ivory,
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
  pressed: { opacity: 0.72 },
  rowLeft: { flex: 1, gap: 4 },
  eventTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 21,
    color: colors.ivory,
  },
  meta: {
    fontSize: 13,
    color: colors.mutedSage,
  },
  amount: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.goldLight,
    marginTop: 2,
  },
});
