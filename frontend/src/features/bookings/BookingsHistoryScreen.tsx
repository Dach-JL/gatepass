import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { bookingsApi, type BookingDetail } from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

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
        title="Sign in to view your bookings"
        subtitle="Track pending reservations, manual payment status, and confirmed orders."
        actionLabel="Sign In"
        onAction={onRequireAuth}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Bookings</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading booking history..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadBookings(false)} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          subtitle="Book tickets from the Discover tab to see your reservations here."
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
              tintColor={colors.indigo}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelectBooking(item.id)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.ref}>{item.bookingReference}</Text>
                <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
              </View>
              <Text style={styles.eventTitle}>{item.event.title}</Text>
              <Text style={styles.meta}>{formatEventDate(item.event.startsAt)}</Text>
              <Text style={styles.total}>{formatMoney(item.totalMinor, item.currency)}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.navy },
  list: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.9 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontSize: 13, fontWeight: '800', color: colors.indigo },
  eventTitle: { fontSize: 16, fontWeight: '700', color: colors.navy, marginTop: spacing.xs },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  total: { fontSize: 15, fontWeight: '700', color: colors.navy, marginTop: spacing.sm },
});
