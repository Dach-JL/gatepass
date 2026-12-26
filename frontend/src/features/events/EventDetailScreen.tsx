import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { bookingsApi, eventsApi, type PublicEventDetail } from '../../api/endpoints';
import { LuxuryArchEmblem } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { EventDetailSkeleton, SyncingPill } from '../../components/Skeleton';
import { ErrorState } from '../../components/StateView';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

interface EventDetailScreenProps {
  eventId: string;
  onBack: () => void;
  onRequireAuth: () => void;
  onBookingCreated: (bookingId: string) => void;
}

export function EventDetailScreen({
  eventId,
  onBack,
  onRequireAuth,
  onBookingCreated,
}: EventDetailScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = `event:detail:${eventId}`;
  const [event, setEvent] = useState<PublicEventDetail | null>(
    () => queryCache.get<PublicEventDetail>(cacheKey) ?? null,
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const cached = queryCache.get<PublicEventDetail>(cacheKey);
    if (cached) {
      setEvent(cached);
      setLoading(false);
      setSyncing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await eventsApi.getPublicDetail(eventId);
      queryCache.set(cacheKey, data);
      setEvent(data);
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load event details.');
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [cacheKey, eventId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const adjustQty = (ticketTypeId: string, maxAvailable: number, delta: number) => {
    setBookingError(null);
    setQuantities((prev) => {
      const current = prev[ticketTypeId] ?? 0;
      const next = Math.max(0, Math.min(Math.min(10, maxAvailable), current + delta));
      return { ...prev, [ticketTypeId]: next };
    });
  };

  const selectedItems = useMemo(() => {
    if (!event) return [];
    return event.ticketTypes
      .map((tt) => ({ ticketType: tt, quantity: quantities[tt.id] ?? 0 }))
      .filter((item) => item.quantity > 0);
  }, [event, quantities]);

  const totalPlaces = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems],
  );

  const totalMinor = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.ticketType.priceMinor * item.quantity, 0),
    [selectedItems],
  );

  const currency = selectedItems[0]?.ticketType.currency ?? event?.ticketTypes[0]?.currency ?? 'ETB';

  const handleBook = async () => {
    if (!accessToken) {
      onRequireAuth();
      return;
    }
    if (!event || selectedItems.length === 0) {
      setBookingError('Select at least one ticket to continue.');
      return;
    }

    setSubmitting(true);
    setBookingError(null);
    try {
      const idempotencyKey = `mob-${event.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await bookingsApi.create(
        accessToken,
        {
          eventId: event.id,
          items: selectedItems.map((i) => ({
            ticketTypeId: i.ticketType.id,
            quantity: i.quantity,
          })),
        },
        idempotencyKey,
      );
      onBookingCreated(res.bookingId);
      queryCache.invalidatePrefix('bookings:');
      queryCache.invalidatePrefix('tickets:');
    } catch (err) {
      setBookingError(err instanceof ApiClientError ? err.message : 'Could not create booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !event) {
    return <EventDetailSkeleton />;
  }

  if (!event) {
    return <ErrorState message={error ?? 'Event not found'} onRetry={() => void loadDetail()} />;
  }

  const ctaLabel = !accessToken
    ? 'Sign in to reserve'
    : totalPlaces > 0
      ? `Reserve ${totalPlaces} ${totalPlaces === 1 ? 'place' : 'places'}`
      : 'Reserve places';

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable
          onPress={onBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
        >
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text style={styles.categoryTag}>{event.category}</Text>
        <View style={styles.navSpacer}>{syncing ? <SyncingPill /> : null}</View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.archWrap}>
          <LuxuryArchEmblem variant="portal" height={156} />
        </View>

        <Text style={styles.title}>{event.title}</Text>
        <Text style={styles.meta}>
          {formatEventDate(event.startsAt)} · {event.timezone}
        </Text>
        <Text style={styles.meta}>
          {event.venueName} — {event.address}, {event.city}
        </Text>
        <Text style={styles.organizer}>Hosted by {event.organizer.displayName}</Text>

        <Text style={styles.description}>{event.description}</Text>

        {event.cancellationPolicy ? (
          <View style={styles.policyBox}>
            <Text style={styles.policyTitle}>Cancellation policy</Text>
            <Text style={styles.policyBody}>{event.cancellationPolicy}</Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Select places</Text>

        {bookingError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{bookingError}</Text>
          </View>
        ) : null}

        {event.ticketTypes.map((tt) => {
          const qty = quantities[tt.id] ?? 0;
          const soldOut = tt.availableQuantity <= 0;
          const active = qty > 0;
          return (
            <View key={tt.id} style={[styles.ticketCard, active && styles.ticketCardActive]}>
              <View style={styles.ticketInfo}>
                <Text style={styles.ticketName}>{tt.name}</Text>
                {tt.description ? <Text style={styles.ticketDesc}>{tt.description}</Text> : null}
                <View style={styles.priceRow}>
                  <Text style={styles.ticketPrice}>{formatMoney(tt.priceMinor, tt.currency)}</Text>
                  <Text style={styles.ticketAvail}>
                    {soldOut ? 'Sold out' : `${tt.availableQuantity} remaining`}
                  </Text>
                </View>
              </View>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityLabel={`Decrease ${tt.name} quantity`}
                  disabled={qty <= 0}
                  onPress={() => adjustQty(tt.id, tt.availableQuantity, -1)}
                  style={[styles.stepBtn, qty <= 0 && styles.stepBtnDisabled]}
                >
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.qtyValue}>{qty}</Text>
                <Pressable
                  accessibilityLabel={`Increase ${tt.name} quantity`}
                  disabled={soldOut || qty >= Math.min(10, tt.availableQuantity)}
                  onPress={() => adjustQty(tt.id, tt.availableQuantity, 1)}
                  style={[
                    styles.stepBtn,
                    (soldOut || qty >= Math.min(10, tt.availableQuantity)) && styles.stepBtnDisabled,
                  ]}
                >
                  <Text style={styles.stepText}>+</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={styles.footerLabel}>Total</Text>
          <Text style={styles.footerTotal}>{formatMoney(totalMinor, currency)}</Text>
        </View>
        <Button
          label={ctaLabel}
          onPress={() => void handleBook()}
          loading={submitting}
          disabled={selectedItems.length === 0}
          style={styles.bookBtn}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backArrow: { fontSize: 22, color: colors.gold },
  categoryTag: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.gold,
  },
  navSpacer: { width: 32 },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  archWrap: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.serifRegular,
    fontSize: 34,
    lineHeight: 39,
    color: colors.ivory,
  },
  meta: {
    fontSize: 14,
    color: colors.mutedSage,
    lineHeight: 20,
  },
  organizer: {
    fontSize: 13,
    color: colors.gold,
    marginTop: 2,
  },
  description: {
    fontSize: 15,
    color: colors.ivory,
    lineHeight: 23,
    marginTop: spacing.md,
  },
  policyBox: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  policyTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.gold,
    marginBottom: 4,
  },
  policyBody: {
    fontSize: 13,
    color: colors.mutedSage,
    lineHeight: 19,
  },
  sectionTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    color: colors.ivory,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  errorBanner: {
    backgroundColor: 'rgba(217, 108, 108, 0.14)',
    borderRadius: radii.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    color: '#F5B8B8',
    fontSize: 13,
  },
  ticketCard: {
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  ticketCardActive: {
    borderColor: colors.gold,
    backgroundColor: colors.surfaceElevated,
  },
  ticketInfo: { flex: 1 },
  ticketName: {
    fontFamily: fonts.serifRegular,
    fontSize: 21,
    color: colors.ivory,
  },
  ticketDesc: {
    fontSize: 12,
    color: colors.mutedSage,
    marginTop: 3,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 6,
  },
  ticketPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.gold,
  },
  ticketAvail: {
    fontSize: 12,
    color: colors.mutedSage,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.obsidianBottom,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    opacity: 0.35,
  },
  stepText: {
    fontSize: 17,
    fontWeight: '500',
    color: colors.goldLight,
  },
  qtyValue: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: colors.ivory,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.obsidianBottom,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  footerLabel: {
    fontSize: 12,
    color: colors.mutedSage,
  },
  footerTotal: {
    fontFamily: fonts.serifMedium,
    fontSize: 24,
    color: colors.ivory,
  },
  bookBtn: {
    minWidth: 176,
  },
});
