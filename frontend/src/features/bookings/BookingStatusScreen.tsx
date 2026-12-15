import { BookingStatus } from '@gatepass/shared';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  bookingsApi,
  paymentsApi,
  type BookingDetail,
  type PaymentIntentResponse,
} from '../../api/endpoints';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

interface BookingStatusScreenProps {
  bookingId: string;
  onBack: () => void;
  onOpenTickets: () => void;
}

export function BookingStatusScreen({
  bookingId,
  onBack,
  onOpenTickets,
}: BookingStatusScreenProps) {
  const { accessToken } = useAuth();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBooking = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await bookingsApi.getById(accessToken, bookingId);
      setBooking(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load booking.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const handleInitiatePayment = async () => {
    if (!accessToken || !booking) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await paymentsApi.initiate(accessToken, booking.id, `pay-${booking.id}`);
      setPaymentIntent(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not initiate payment.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!accessToken || !booking) return;
    setActionLoading(true);
    setError(null);
    try {
      await bookingsApi.cancel(accessToken, booking.id, 'Cancelled from mobile app');
      await loadBooking();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel booking.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading booking status..." />;
  }

  if (!booking) {
    return <ErrorState message={error ?? 'Booking not found'} onRetry={() => void loadBooking()} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle}>Booking {booking.bookingReference}</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.refText}>{booking.bookingReference}</Text>
            <StatusBadge label={booking.status} tone={getStatusTone(booking.status)} />
          </View>
          <Text style={styles.eventTitle}>{booking.event.title}</Text>
          <Text style={styles.meta}>
            {formatEventDate(booking.event.startsAt)} · {booking.event.venueName}, {booking.event.city}
          </Text>

          {booking.status === BookingStatus.PENDING_PAYMENT && booking.expiresAt ? (
            <View style={styles.warningBox}>
              <Text style={styles.warningTitle}>Reservation expires at</Text>
              <Text style={styles.warningBody}>{formatEventDate(booking.expiresAt)}</Text>
            </View>
          ) : null}

          <View style={styles.divider} />
          {booking.items.map((item) => (
            <View key={item.id} style={styles.lineItem}>
              <Text style={styles.lineLabel}>
                {item.quantity} × {item.ticketType?.name ?? 'Ticket'}
              </Text>
              <Text style={styles.lineValue}>
                {formatMoney(item.lineTotalMinor, booking.currency)}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.lineItem}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>
              {formatMoney(booking.totalMinor, booking.currency)}
            </Text>
          </View>
        </View>

        {paymentIntent ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment Instructions ({paymentIntent.provider})</Text>
            <Text style={styles.meta}>Reference: {paymentIntent.providerReference}</Text>
            <Text style={styles.instructions}>
              {paymentIntent.metadataJson?.instructions ??
                'Complete payment and wait for organizer confirmation.'}
            </Text>
            <Button
              label="Refresh Booking Status"
              variant="secondary"
              onPress={() => void loadBooking()}
              style={styles.mtMd}
            />
          </View>
        ) : null}

        {booking.status === BookingStatus.CONFIRMED ? (
          <Button label="Open My Tickets & QR Pass" onPress={onOpenTickets} />
        ) : null}

        {booking.status === BookingStatus.PENDING_PAYMENT ? (
          <View style={styles.actions}>
            {!paymentIntent ? (
              <Button
                label="Initiate Manual Payment"
                onPress={() => void handleInitiatePayment()}
                loading={actionLoading}
              />
            ) : null}
            <Button
              label="Cancel Reservation"
              variant="danger"
              onPress={() => void handleCancel()}
              loading={actionLoading}
            />
          </View>
        ) : null}
      </ScrollView>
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
  navTitle: { fontSize: 15, fontWeight: '700', color: colors.navy },
  navSpacer: { width: 56 },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refText: { fontSize: 14, fontWeight: '800', color: colors.indigo },
  eventTitle: { fontSize: 19, fontWeight: '700', color: colors.navy, marginTop: spacing.sm },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  warningBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: '#FFFBEB',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningTitle: { fontSize: 12, fontWeight: '700', color: colors.amber },
  warningBody: { fontSize: 13, color: colors.navy, marginTop: 2, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  lineItem: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 },
  lineLabel: { fontSize: 14, color: colors.navy },
  lineValue: { fontSize: 14, fontWeight: '600', color: colors.navy },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.navy },
  totalValue: { fontSize: 16, fontWeight: '800', color: colors.indigo },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.navy },
  instructions: { fontSize: 13, color: colors.navy, lineHeight: 20, marginTop: spacing.sm },
  actions: { gap: spacing.sm },
  mtMd: { marginTop: spacing.md },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600' },
});
