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
import { Path, Svg } from 'react-native-svg';
import { ApiClientError } from '../../api/client';
import { eventsApi, type PublicEventSummary } from '../../api/endpoints';
import { LuxuryArchEmblem } from '../../components/ArchMotif';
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

  const hasActiveFilter = search.trim().length > 0 || category !== 'All' || cityFilter.trim().length > 0;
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
          <Input
            label="Event or venue"
            placeholder="Title, venue, description..."
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />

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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search and filter events"
            onPress={() => setFilterMode(true)}
            style={styles.searchIconBtn}
            hitSlop={10}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path
                d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35"
                stroke={colors.gold}
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </View>

        <Text style={styles.heroHeading}>An evening worth{'\n'}keeping</Text>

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
                style={({ pressed }) => [styles.featuredWrap, pressed && styles.rowPressed]}
              >
                <LuxuryArchEmblem variant="waves" height={176} />
                <View style={styles.featuredMetaWrap}>
                  <View style={styles.featuredLeft}>
                    <Text style={styles.featuredTag}>{featured.category}</Text>
                    <Text style={styles.featuredTitle}>{featured.title}</Text>
                    <Text style={styles.rowSub}>
                      {formatShortDate(featured.startsAt)} · {formatTimeOnly(featured.startsAt)} ·{' '}
                      {featured.venueName}, {featured.city}
                    </Text>
                  </View>
                  <Text style={styles.rowActionGold}>View</Text>
                </View>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View event ${item.title}`}
              onPress={() => onSelectEvent(item.id)}
              style={({ pressed }) => [styles.eventRow, pressed && styles.rowPressed]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.eventTitle}>{item.title}</Text>
                <Text style={styles.rowSub}>
                  {formatShortDate(item.startsAt)} · {item.venueName}, {item.city}
                </Text>
              </View>
              <Text style={styles.rowActionGold}>{item.category}</Text>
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
    fontSize: 20,
    letterSpacing: 0.6,
    color: colors.gold,
  },
  searchIconBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroHeading: {
    fontFamily: fonts.serifRegular,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ivory,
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
    paddingBottom: spacing.xxl,
  },
  featuredWrap: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  featuredMetaWrap: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  featuredLeft: {
    flex: 1,
  },
  featuredTag: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.gold,
    marginBottom: 4,
  },
  featuredTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 26,
    lineHeight: 30,
    color: colors.ivory,
  },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  rowPressed: {
    opacity: 0.72,
  },
  rowLeft: {
    flex: 1,
    gap: 4,
  },
  eventTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 21,
    lineHeight: 26,
    color: colors.ivory,
  },
  rowSub: {
    fontSize: 13,
    color: colors.mutedSage,
    marginTop: 2,
  },
  rowActionGold: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.gold,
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
