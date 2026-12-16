import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { organizerApi, type OrganizerEventItem } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface OrganizerEventsScreenProps {
  onSelectEvent: (event: OrganizerEventItem) => void;
  onCreateEvent: () => void;
}

export function OrganizerEventsScreen({
  onSelectEvent,
  onCreateEvent,
}: OrganizerEventsScreenProps) {
  const { accessToken } = useAuth();
  const [events, setEvents] = useState<OrganizerEventItem[]>([]);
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
        const res = await organizerApi.listMyEvents(accessToken);
        setEvents(res.data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load organizer events.');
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

  const publishedCount = events.filter((e) => e.status === 'PUBLISHED').length;
  const draftCount = events.filter((e) => e.status === 'DRAFT').length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Organizer Hub</Text>
            <Text style={styles.subtitle}>Manage events, tickets, staff & attendance</Text>
          </View>
          <Button label="+ New Event" onPress={onCreateEvent} style={styles.newBtn} />
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{events.length}</Text>
            <Text style={styles.kpiLabel}>Total</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={[styles.kpiValue, { color: colors.teal }]}>{publishedCount}</Text>
            <Text style={styles.kpiLabel}>Published</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={[styles.kpiValue, { color: colors.amber }]}>{draftCount}</Text>
            <Text style={styles.kpiLabel}>Drafts</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <LoadingState message="Loading your events..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No events yet"
          subtitle="Create your first draft event, add ticket types, and publish."
          actionLabel="Create Draft Event"
          onAction={onCreateEvent}
        />
      ) : (
        <FlatList
          data={events}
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
              onPress={() => onSelectEvent(item)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.rowBetween}>
                <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
                <Text style={styles.meta}>{formatEventDate(item.startsAt)}</Text>
              </View>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <Text style={styles.meta}>
                {item.venueName} · {item.city} · Cap {item.capacity}
              </Text>
              <View style={styles.statsRow}>
                <Text style={styles.statText}>Tickets: {item._count.tickets}</Text>
                <Text style={styles.statText}>Bookings: {item._count.bookings}</Text>
                <Text style={styles.statText}>Check-ins: {item._count.checkIns}</Text>
              </View>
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
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.navy },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  newBtn: { minHeight: 40, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  kpiRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  kpiValue: { fontSize: 20, fontWeight: '800', color: colors.navy },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted, marginTop: 2 },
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
  eventTitle: { fontSize: 17, fontWeight: '700', color: colors.navy, marginTop: spacing.sm },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  statText: { fontSize: 12, fontWeight: '600', color: colors.navy },
});
