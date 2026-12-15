import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { ticketsApi, type AttendeeTicketSummary } from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface TicketWalletScreenProps {
  onSelectTicket: (ticketId: string) => void;
  onRequireAuth: () => void;
}

export function TicketWalletScreen({
  onSelectTicket,
  onRequireAuth,
}: TicketWalletScreenProps) {
  const { accessToken } = useAuth();
  const [tickets, setTickets] = useState<AttendeeTicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await ticketsApi.listMine(accessToken);
        setTickets(data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load tickets.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    void loadTickets(false);
  }, [loadTickets]);

  if (!accessToken) {
    return (
      <EmptyState
        title="Sign in to view your tickets"
        subtitle="Confirmed bookings issue digital QR passes here for event entry."
        actionLabel="Sign In"
        onAction={onRequireAuth}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Tickets</Text>
        <Text style={styles.subtitle}>Tap an issued ticket to present your QR pass</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading ticket wallet..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTickets(false)} />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No issued tickets yet"
          subtitle="Free bookings issue tickets immediately; paid bookings issue tickets after payment confirmation."
        />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadTickets(true)}
              tintColor={colors.indigo}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ticket ${item.publicReference} for ${item.event.title}`}
              onPress={() => onSelectTicket(item.id)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.ref}>{item.publicReference}</Text>
                <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
              </View>
              <Text style={styles.eventTitle}>{item.event.title}</Text>
              <Text style={styles.ticketType}>{item.ticketType.name}</Text>
              <Text style={styles.meta}>
                {formatEventDate(item.event.startsAt)} · {item.event.venueName}
              </Text>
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
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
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
  eventTitle: { fontSize: 17, fontWeight: '700', color: colors.navy, marginTop: spacing.xs },
  ticketType: { fontSize: 13, fontWeight: '600', color: colors.teal, marginTop: 2 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
});
