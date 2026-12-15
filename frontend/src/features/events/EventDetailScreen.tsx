import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { bookingsApi, eventsApi, type PublicEventDetail } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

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
  const [event, setEvent] = useState<PublicEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await eventsApi.getPublicDetail(eventId);
      setEvent(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load event details.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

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
    } catch (err) {
      setBookingError(err instanceof ApiClientError ? err.message : 'Could not create booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading event..." />;
  }

  if (error || !event) {
    return <ErrorState message={error ?? 'Event not found'} onRetry={() => void loadDetail()} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button">
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Event Details
        </Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <StatusBadge label={event.category} tone="info" />
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.meta}>
            {formatEventDate(event.startsAt)} ({event.timezone})
          </Text>
          <Text style={styles.meta}>
            {event.venueName} — {event.address}, {event.city}
          </Text>
          <Text style={styles.organizer}>Organized by {event.organizer.displayName}</Text>
          <Text style={styles.description}>{event.description}</Text>
          {event.cancellationPolicy ? (
            <View style={styles.policyBox}>
              <Text style={styles.policyTitle}>Cancellation Policy</Text>
              <Text style={styles.policyBody}>{event.cancellationPolicy}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>Select Tickets</Text>
        {bookingError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{bookingError}</Text>
          </View>
        ) : null}

        {event.ticketTypes.map((tt) => {
          const qty = quantities[tt.id] ?? 0;
          const soldOut = tt.availableQuantity <= 0;
          return (
            <View key={tt.id} style={styles.ticketCard}>
              <View style={styles.ticketInfo}>
                <Text style={styles.ticketName}>{tt.name}</Text>
                {tt.description ? <Text style={styles.ticketDesc}>{tt.description}</Text> : null}
                <Text style={styles.ticketPrice}>{formatMoney(tt.priceMinor, tt.currency)}</Text>
                <Text style={styles.ticketAvail}>
                  {soldOut ? 'Sold out' : `${tt.availableQuantity} remaining`}
                </Text>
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
          <Text style={styles.footerLabel}>Estimated Total</Text>
          <Text style={styles.footerTotal}>{formatMoney(totalMinor, currency)}</Text>
        </View>
        <Button
          label={accessToken ? 'Book Tickets' : 'Sign In to Book'}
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
  container: { flex: 1, backgroundColor: colors.background },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 15, fontWeight: '600', color: colors.indigo },
  navTitle: { fontSize: 16, fontWeight: '700', color: colors.navy },
  navSpacer: { width: 56 },
  content: { padding: spacing.lg, gap: spacing.md },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { fontSize: 22, fontWeight: '800', color: colors.navy, marginTop: spacing.sm },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 4, fontWeight: '500' },
  organizer: { fontSize: 13, color: colors.indigo, fontWeight: '600', marginTop: spacing.sm },
  description: { fontSize: 14, color: colors.navy, lineHeight: 21, marginTop: spacing.md },
  policyBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  policyTitle: { fontSize: 12, fontWeight: '700', color: colors.navy },
  policyBody: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.navy, marginTop: spacing.xs },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600' },
  ticketCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ticketInfo: { flex: 1, paddingRight: spacing.md },
  ticketName: { fontSize: 15, fontWeight: '700', color: colors.navy },
  ticketDesc: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  ticketPrice: { fontSize: 15, fontWeight: '700', color: colors.indigo, marginTop: spacing.xs },
  ticketAvail: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  stepBtnDisabled: { opacity: 0.4 },
  stepText: { fontSize: 18, fontWeight: '700', color: colors.navy },
  qtyValue: { width: 24, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.navy },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerLabel: { fontSize: 12, color: colors.textMuted },
  footerTotal: { fontSize: 18, fontWeight: '800', color: colors.navy },
  bookBtn: { minWidth: 160 },
});
