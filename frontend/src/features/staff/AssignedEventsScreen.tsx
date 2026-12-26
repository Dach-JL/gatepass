import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { staffApi, type StaffAssignedEvent } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { fonts, formatShortDate, formatTimeOnly, spacing } from '../../theme/tokens';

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
        <Text style={styles.eyebrow}>Entry staff</Text>
        <Text style={styles.title}>Your doors</Text>
        <Text style={styles.subtitle}>Select an assigned event to validate guest invitations</Text>
      </View>

      {loading ? (
        <LoadingState message="Loading assigned events..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No assigned doors"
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
              tintColor={colors.gold}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.eventTitle}>{item.title}</Text>
                <Text style={styles.assignedTag}>Assigned</Text>
              </View>
              <Text style={styles.meta}>
                {formatShortDate(item.startsAt)} · {formatTimeOnly(item.startsAt)} ·{' '}
                {item.venueName}, {item.city}
              </Text>
              <Text style={styles.progressText}>
                Admitted {item._count.checkIns} of {item._count.tickets} issued
              </Text>
              <View style={styles.actionsRow}>
                <Button
                  label="Open scanner"
                  onPress={() => onOpenScanner(item)}
                  style={styles.flexBtn}
                />
                <Button
                  label="Scan history"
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
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: 5,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  eventTitle: {
    flex: 1,
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    color: colors.ivory,
  },
  assignedTag: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.gold,
  },
  meta: {
    fontSize: 13,
    color: colors.mutedSage,
  },
  progressText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.goldLight,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flexBtn: { flex: 1 },
});
