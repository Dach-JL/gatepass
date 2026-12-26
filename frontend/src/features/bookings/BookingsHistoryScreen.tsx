import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { bookingsApi, type BookingDetail } from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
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
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await bookingsApi.listMine(accessToken);
        setBookings(res.data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load bookings.');
      } finally {
        setLoading(false);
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
        <Text style={styles.eyebrow}>GatePass</Text>
        <Text style={styles.title}>Booking history</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading booking history..." />
      ) : error ? (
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
