import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { ticketsApi, type AttendeeTicketSummary } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { ListRowsSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatShortDate, formatTimeOnly, spacing } from '../../theme/tokens';

interface TicketWalletScreenProps {
  onSelectTicket: (ticketId: string) => void;
  onRequireAuth: () => void;
}

export function TicketWalletScreen({
  onSelectTicket,
  onRequireAuth,
}: TicketWalletScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = 'tickets:mine';
  const [tickets, setTickets] = useState<AttendeeTicketSummary[]>(
    () => queryCache.get<AttendeeTicketSummary[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => Boolean(accessToken) && !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) {
        setLoading(false);
        return;
      }
      const cached = queryCache.get<AttendeeTicketSummary[]>(cacheKey);
      if (isRefresh) setRefreshing(true);
      else if (cached) {
        setTickets(cached);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await ticketsApi.listMine(accessToken);
        queryCache.set(cacheKey, data);
        setTickets(data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load tickets.');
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
    void loadTickets(false);
  }, [loadTickets]);

  if (!accessToken) {
    return (
      <EmptyState
        title="Sign in for invitations"
        subtitle="Confirmed reservations place your digital QR passes here for entrance."
        actionLabel="Sign in"
        onAction={onRequireAuth}
      />
    );
  }

  const nextTicket = tickets.find((t) => t.status === 'ISSUED') ?? tickets[0];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.eyebrow}>GatePass</Text>
          {syncing ? <SyncingPill /> : null}
        </View>
        <Text style={styles.title}>My invitations</Text>
        <Text style={styles.subtitle}>Tap an invitation to present your QR pass</Text>
      </View>

      {loading && tickets.length === 0 ? (
        <ListRowsSkeleton rows={4} />
      ) : error && tickets.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadTickets(false)} />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No invitations yet"
          subtitle="Free bookings issue passes immediately; paid bookings issue after verification."
        />
      ) : (
        <>
          <FlatList
            data={tickets}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadTickets(true)}
                tintColor={colors.gold}
              />
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ticket ${item.publicReference} for ${item.event.title}`}
                onPress={() => onSelectTicket(item.id)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.rowLeft}>
                  <Text style={styles.eventTitle}>{item.event.title}</Text>
                  <Text style={styles.ticketType}>
                    {item.ticketType.name} · {item.publicReference}
                  </Text>
                  <Text style={styles.meta}>
                    {formatShortDate(item.event.startsAt)} · {formatTimeOnly(item.event.startsAt)} ·{' '}
                    {item.event.venueName}
                  </Text>
                </View>
                <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
              </Pressable>
            )}
          />
          {nextTicket ? (
            <View style={styles.bottomCtaWrap}>
              <Button
                label="Open next invitation"
                onPress={() => onSelectTicket(nextTicket.id)}
              />
            </View>
          ) : null}
        </>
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
  subtitle: {
    fontSize: 13,
    color: colors.mutedSage,
    marginTop: 4,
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
  ticketType: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.gold,
  },
  meta: {
    fontSize: 12,
    color: colors.mutedSage,
  },
  bottomCtaWrap: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.obsidianBottom,
  },
});
