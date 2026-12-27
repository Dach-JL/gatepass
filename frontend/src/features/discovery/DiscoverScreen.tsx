import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError } from '../../api/client';
import { eventsApi, type PublicEventSummary } from '../../api/endpoints';
import { LuxuryArchEmblem } from '../../components/ArchMotif';
import { BorderBeamSearch } from '../../components/BorderBeamSearch';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { DiscoverSkeleton, SyncingPill } from '../../components/Skeleton';
import { EmptyState, ErrorState } from '../../components/StateView';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatShortDate, formatTimeOnly, radii, spacing } from '../../theme/tokens';

const CATEGORIES = ['All', 'Music', 'Arts', 'Technology', 'Business', 'Sports'];

interface DiscoverScreenProps {
  onSelectEvent: (eventId: string) => void;
}

export function DiscoverScreen({ onSelectEvent }: DiscoverScreenProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [category, setCategory] = useState('All');
  const [filterMode, setFilterMode] = useState(false);
  const initialCacheKey = `events:public::All`;
  const [events, setEvents] = useState<PublicEventSummary[]>(
    () => queryCache.get<PublicEventSummary[]>(initialCacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => !queryCache.get(initialCacheKey));
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (isRefresh = false) => {
      const cacheKey = `events:public:${search.trim()}:${category}`;
      const cached = queryCache.get<PublicEventSummary[]>(cacheKey);

      if (isRefresh) {
        setRefreshing(true);
      } else if (cached) {
        setEvents(cached);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await eventsApi.listPublic({ search, category });
        queryCache.set(cacheKey, res.data);
        setEvents(res.data);
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiClientError ? err.message : 'Failed to load events.');
        }
      } finally {
        setLoading(false);
        setSyncing(false);
        setRefreshing(false);
      }
    },
    [search, category],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadEvents(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  const filteredEvents = useMemo(() => {
    const needle = cityFilter.trim().toLowerCase();
    if (!needle) return events;
    return events.filter(
      (ev) =>
        ev.city.toLowerCase().includes(needle) ||
        ev.venueName.toLowerCase().includes(needle),
    );
  }, [events, cityFilter]);

  const hasFilterDrawer = category !== 'All' || cityFilter.trim().length > 0;
  const hasActiveFilter = search.trim().length > 0 || hasFilterDrawer;
  const featured = !hasActiveFilter && filteredEvents.length > 0 ? filteredEvents[0] : null;
  const listEvents = featured ? filteredEvents.slice(1) : filteredEvents;

  if (filterMode) {
    return (
      <View style={styles.container}>
        <View style={styles.navBar}>
          <Pressable
            onPress={() => setFilterMode(false)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close search and filter"
          >
            <Text style={styles.backArrow}>←</Text>
          </Pressable>
          <Text style={styles.navHeading}>Search & filter</Text>
          <Pressable
            onPress={() => {
              setSearch('');
              setCityFilter('');
              setCategory('All');
            }}
            hitSlop={8}
          >
            <Text style={styles.clearLink}>Clear</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.filterContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.fieldLabel}>Event or venue</Text>
          <View style={styles.filterBeamWrap}>
            <BorderBeamSearch
              value={search}
              onChangeText={setSearch}
              placeholder="Title, venue, description..."
              autoFocus
            />
          </View>

          <Input
            label="City"
            placeholder="Addis Ababa, Hawassa..."
            value={cityFilter}
            onChangeText={setCityFilter}
          />

          <Text style={styles.fieldLabel}>Category</Text>
          <View style={styles.chipGrid}>
            {CATEGORIES.map((cat) => {
              const active = cat === category;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setCategory(cat)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.resultCountText}>
            {loading
              ? 'Searching curated evenings...'
              : `${filteredEvents.length} published ${filteredEvents.length === 1 ? 'event' : 'events'} available`}
          </Text>

          <Button
            label={`Show ${filteredEvents.length} results`}
            onPress={() => setFilterMode(false)}
            style={styles.showResultsBtn}
          />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <Text style={styles.brandWordmark}>GatePass</Text>
            {syncing ? <SyncingPill /> : null}
          </View>
          <View style={styles.liveCountPill}>
            <Text style={styles.liveCountText}>
              {cityFilter.trim()
                ? cityFilter.trim()
                : `${filteredEvents.length} ${filteredEvents.length === 1 ? 'event' : 'events'}`}
            </Text>
          </View>
        </View>

        <Text style={styles.heroHeading}>An evening worth{'\n'}keeping</Text>

        <View style={styles.beamSearchWrap}>
          <BorderBeamSearch
            value={search}
            onChangeText={setSearch}
            onPressFilter={() => setFilterMode(true)}
            filterActive={hasFilterDrawer}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {CATEGORIES.map((cat) => {
            const active = cat === category;
            return (
              <Pressable
                key={cat}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(cat)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && events.length === 0 ? (
        <DiscoverSkeleton />
      ) : error && events.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadEvents(false)} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="No published events"
          subtitle="Try adjusting your filters or refresh to discover upcoming gatherings."
          actionLabel={hasActiveFilter ? 'Reset filters' : 'Refresh'}
          onAction={() => {
            if (hasActiveFilter) {
              setSearch('');
              setCityFilter('');
              setCategory('All');
            } else {
              void loadEvents(true);
            }
          }}
        />
      ) : (
        <FlatList
          data={listEvents}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadEvents(true)}
              tintColor={colors.gold}
            />
          }
          ListHeaderComponent={
            featured ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Featured event ${featured.title}`}
                onPress={() => onSelectEvent(featured.id)}
                style={({ pressed }) => [styles.featuredCard, pressed && styles.rowPressed]}
              >
                <View style={styles.featuredArchCenter}>
                  <LuxuryArchEmblem variant="waves" height={164} />
                </View>

                <View style={styles.featuredFooter}>
                  <View style={styles.featuredLeft}>
                    <View style={styles.featuredBadgeRow}>
                      <Text style={styles.featuredTag}>Featured · {featured.category}</Text>
                    </View>
                    <Text style={styles.featuredTitle}>{featured.title}</Text>
                    <Text style={styles.rowSub}>
                      {formatShortDate(featured.startsAt)} · {formatTimeOnly(featured.startsAt)} ·{' '}
                      {featured.venueName}, {featured.city}
                    </Text>
                  </View>
                  <View style={styles.viewPill}>
                    <Text style={styles.viewPillText}>View</Text>
                  </View>
                </View>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View event ${item.title}`}
              onPress={() => onSelectEvent(item.id)}
              style={({ pressed }) => [styles.eventCard, pressed && styles.rowPressed]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.itemCategory}>{item.category}</Text>
                <Text style={styles.eventTitle}>{item.title}</Text>
                <Text style={styles.rowSub}>
                  {formatShortDate(item.startsAt)} · {item.venueName}, {item.city}
                </Text>
              </View>
              <Text style={styles.rowArrowGold}>›</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  brandWordmark: {
    fontFamily: fonts.serifMedium,
    fontSize: 21,
    letterSpacing: 0.6,
    color: colors.gold,
  },
  liveCountPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceInput,
  },
  liveCountText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.mutedSage,
    letterSpacing: 0.3,
  },
  heroHeading: {
    fontFamily: fonts.serifRegular,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ivory,
    marginTop: spacing.md,
  },
  beamSearchWrap: {
    marginTop: spacing.md,
  },
  chipRow: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    gap: spacing.sm,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: {
    backgroundColor: 'rgba(223, 193, 120, 0.16)',
    borderColor: colors.gold,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.mutedSage,
  },
  chipTextActive: {
    color: colors.goldLight,
  },
  listContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  featuredCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.lg,
    marginBottom: spacing.xs,
  },
  featuredArchCenter: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  featuredFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  featuredLeft: {
    flex: 1,
  },
  featuredBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  featuredTag: {
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.gold,
    fontWeight: '600',
  },
  featuredTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 27,
    lineHeight: 31,
    color: colors.ivory,
  },
  viewPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: 'rgba(223, 193, 120, 0.16)',
    borderWidth: 1,
    borderColor: colors.gold,
  },
  viewPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.goldLight,
  },
  eventCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: 14,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  rowPressed: {
    opacity: 0.78,
  },
  rowLeft: {
    flex: 1,
    gap: 3,
  },
  itemCategory: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.gold,
  },
  eventTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    lineHeight: 26,
    color: colors.ivory,
  },
  rowSub: {
    fontSize: 13,
    color: colors.mutedSage,
    marginTop: 2,
  },
  rowArrowGold: {
    fontSize: 22,
    color: colors.gold,
    fontWeight: '500',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  backArrow: {
    fontSize: 22,
    color: colors.gold,
  },
  navHeading: {
    fontFamily: fonts.serifRegular,
    fontSize: 24,
    color: colors.ivory,
  },
  clearLink: {
    fontSize: 13,
    color: colors.gold,
  },
  filterContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  filterBeamWrap: {
    marginBottom: spacing.md,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.gold,
    letterSpacing: 0.4,
    marginBottom: spacing.sm,
  },
  resultCountText: {
    fontSize: 13,
    color: colors.mutedSage,
    marginBottom: spacing.md,
  },
  showResultsBtn: {
    marginTop: spacing.xs,
  },
});
