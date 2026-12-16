import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { staffApi, type StaffAssignedEvent } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface AssignedEventsScreenProps {
  onOpenScanner: (event: StaffAssignedEvent) => void;
  onOpenHistory: (event: StaffAssignedEvent) => void;
}

export function AssignedEventsScreen({
  onOpenScanner,
  onOpenHistory,
}: AssignedEventsScreenProps) {
  const { accessToken } = useAuth();
  const [events, setEvents] = useState<StaffAssignedEvent[]>([]);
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
        const data = await staffApi.listAssignedEvents(accessToken);
        setEvents(data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load assigned events.');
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

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Assigned Events</Text>
        <Text style={styles.subtitle}>Select an assigned event to validate entry QR codes</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading assigned events..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No assigned events"
          subtitle="Ask your event organizer to assign your account as entry staff."
          actionLabel="Refresh"
          onAction={() => void load(true)}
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
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusBadge label="ASSIGNED" tone="success" />
                <Text style={styles.meta}>{formatEventDate(item.startsAt)}</Text>
              </View>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <Text style={styles.meta}>
                {item.venueName} · {item.city}
              </Text>
              <Text style={styles.progressText}>
                Checked in: {item._count.checkIns} / {item._count.tickets} issued
              </Text>
              <View style={styles.actionsRow}>
                <Button
                  label="Open QR Scanner"
                  onPress={() => onOpenScanner(item)}
                  style={styles.flexBtn}
                />
                <Button
                  label="Scan History"
                  variant="secondary"
                  onPress={() => onOpenHistory(item)}
                  style={styles.flexBtn}
                />
              </View>
            </View>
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eventTitle: { fontSize: 18, fontWeight: '700', color: colors.navy, marginTop: spacing.sm },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  progressText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.teal,
    marginTop: spacing.sm,
  },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  flexBtn: { flex: 1 },
});
