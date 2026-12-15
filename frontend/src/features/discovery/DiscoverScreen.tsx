import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError } from '../../api/client';
import { eventsApi, type PublicEventSummary } from '../../api/endpoints';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

const CATEGORIES = ['All', 'Technology', 'Music', 'Business', 'Arts', 'Sports'];

interface DiscoverScreenProps {
  onSelectEvent: (eventId: string) => void;
}

export function DiscoverScreen({ onSelectEvent }: DiscoverScreenProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [events, setEvents] = useState<PublicEventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await eventsApi.listPublic({ search, category });
        setEvents(res.data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Failed to load events.');
      } finally {
        setLoading(false);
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

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <Text style={styles.brand}>GATEPASS</Text>
        <Text style={styles.headerSub}>Discover verified events near you</Text>
        <TextInput
          accessibilityLabel="Search events"
          placeholder="Search events, venues, cities..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
          returnKeyType="search"
        />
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

      {loading ? (
        <LoadingState message="Loading published events..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadEvents(false)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No published events found"
          subtitle="Try adjusting your search or category filter, or check back soon."
          actionLabel="Refresh"
          onAction={() => void loadEvents(true)}
        />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadEvents(true)}
              tintColor={colors.indigo}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View event ${item.title}`}
              onPress={() => onSelectEvent(item.id)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <View style={styles.cardHeaderRow}>
                <StatusBadge label={item.category} tone="info" />
                <Text style={styles.dateText}>{formatEventDate(item.startsAt)}</Text>
              </View>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <Text style={styles.venueText}>
                {item.venueName} · {item.city}
              </Text>
              <Text style={styles.description} numberOfLines={2}>
                {item.description}
              </Text>
              <View style={styles.cardFooter}>
                <Text style={styles.organizerText}>By {item.organizer.displayName}</Text>
                <View style={styles.ctaPill}>
                  <Text style={styles.ctaPillText}>View Tickets</Text>
                </View>
              </View>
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
    backgroundColor: colors.background,
  },
  topHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  brand: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.navy,
    letterSpacing: 1.5,
  },
  headerSub: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: spacing.md,
  },
  searchInput: {
    minHeight: 44,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.navy,
  },
  chipRow: {
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.indigo,
    borderColor: colors.indigo,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.navy,
  },
  chipTextActive: {
    color: colors.surface,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPressed: {
    opacity: 0.9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  eventTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.navy,
  },
  venueText: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  description: {
    marginTop: spacing.sm,
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
  },
  cardFooter: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  organizerText: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '500',
  },
  ctaPill: {
    backgroundColor: colors.indigo,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.sm,
  },
  ctaPillText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '700',
  },
});
