import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { organizerApi, type OrganizerEventItem } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { OrganizerDashboardSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatShortDate, radii, spacing } from '../../theme/tokens';

interface OrganizerEventsScreenProps {
  onSelectEvent: (event: OrganizerEventItem) => void;
  onCreateEvent: () => void;
}

export function OrganizerEventsScreen({
  onSelectEvent,
  onCreateEvent,
}: OrganizerEventsScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = 'org:events';
  const [events, setEvents] = useState<OrganizerEventItem[]>(
    () => queryCache.get<OrganizerEventItem[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) return;
      const cached = queryCache.get<OrganizerEventItem[]>(cacheKey);
      if (isRefresh) setRefreshing(true);
      else if (cached) {
        setEvents(cached);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await organizerApi.listMyEvents(accessToken);
        queryCache.set(cacheKey, res.data);
        setEvents(res.data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load organizer events.');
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

  const publishedCount = events.filter((e) => e.status === 'PUBLISHED').length;
  const draftCount = events.filter((e) => e.status === 'DRAFT').length;
  const totalCapacity = events.reduce((sum, e) => sum + e.capacity, 0);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <View style={styles.eyebrowRow}>
              <Text style={styles.eyebrow}>Organizer</Text>
              {syncing ? <SyncingPill /> : null}
            </View>
            <Text style={styles.title}>Overview</Text>
          </View>
          <Button label="Create event" onPress={onCreateEvent} style={styles.newBtn} />
        </View>

        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{events.length}</Text>
            <Text style={styles.kpiLabel}>Events</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={[styles.kpiValue, styles.kpiGold]}>{publishedCount}</Text>
            <Text style={styles.kpiLabel}>Published</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{draftCount}</Text>
            <Text style={styles.kpiLabel}>Drafts</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{totalCapacity}</Text>
            <Text style={styles.kpiLabel}>Total places</Text>
          </View>
        </View>
      </View>

      {loading && events.length === 0 ? (
        <OrganizerDashboardSkeleton />
      ) : error && events.length === 0 ? (
        <ErrorState message={error} onRetry={() => void load(false)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No events yet"
          subtitle="Create your first draft event, add ticket categories, and publish."
          actionLabel="Create event"
          onAction={onCreateEvent}
        />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<Text style={styles.listHeaderLabel}>My events</Text>}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.gold}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelectEvent(item)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.eventTitle}>{item.title}</Text>
                <Text style={styles.meta}>
                  {formatShortDate(item.startsAt)} · {item.city} · Cap {item.capacity}
                </Text>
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
    gap: spacing.md,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  eyebrow: {
    fontFamily: fonts.serifMedium,
    fontSize: 16,
    color: colors.gold,
  },
  title: {
    fontFamily: fonts.serifRegular,
    fontSize: 32,
    color: colors.ivory,
  },
  newBtn: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
  },
  kpiValue: {
    fontFamily: fonts.serifMedium,
    fontSize: 28,
    color: colors.ivory,
  },
  kpiGold: {
    color: colors.gold,
  },
  kpiLabel: {
    fontSize: 12,
    color: colors.mutedSage,
    marginTop: 2,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  listHeaderLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.gold,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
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
    fontSize: 12,
    color: colors.mutedSage,
  },
});
