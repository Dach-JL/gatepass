import { BookingStatus } from '@gatepass/shared';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  bookingsApi,
  paymentsApi,
  type BookingDetail,
  type PaymentIntentResponse,
} from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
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
  const [feedback, setFeedback] = useState<string | null>(null);

  // Manual proof upload fields
  const [txRef, setTxRef] = useState('');
  const [note, setNote] = useState('');
  const [pickedImageDataUrl, setPickedImageDataUrl] = useState<string | null>(null);

  const loadBooking = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await bookingsApi.getById(accessToken, bookingId);
      setBooking(data);
      const latestPayment = data.payments?.[0] ?? null;
      if (latestPayment) {
        setPaymentIntent(latestPayment);
        if (latestPayment.metadataJson?.manualProof?.transactionReference) {
          setTxRef(latestPayment.metadataJson.manualProof.transactionReference);
        }
      }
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
    setFeedback(null);
    try {
      const res = await paymentsApi.initiate(accessToken, booking.id, `pay-${booking.id}`);
      setPaymentIntent(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not initiate payment.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePickScreenshot = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required to attach your payment screenshot.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.4,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]) {
      return;
    }

    const asset = result.assets[0];
    if (!asset.base64) {
      setError('Could not read image data. Please choose another screenshot.');
      return;
    }

    const mime =
      asset.mimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(asset.mimeType)
        ? asset.mimeType.toLowerCase()
        : 'image/jpeg';

    const dataUrl = `data:${mime};base64,${asset.base64}`;
    if (dataUrl.length > 2_000_000) {
      setError('Selected screenshot is too large. Please crop or choose a smaller screenshot.');
      return;
    }

    setPickedImageDataUrl(dataUrl);
  };

  const handleSubmitProof = async () => {
    if (!accessToken || !paymentIntent) return;
    if (!pickedImageDataUrl) {
      setError('Please select your payment screenshot first.');
      return;
    }

    setActionLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await paymentsApi.submitProof(accessToken, paymentIntent.id, {
        proofImageUrl: pickedImageDataUrl,
        transactionReference: txRef.trim() || undefined,
        note: note.trim() || undefined,
      });
      setPaymentIntent(updated);
      setPickedImageDataUrl(null);
      setFeedback('Payment screenshot submitted! The organizer will review and confirm your tickets.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not upload payment proof.');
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

  const submittedProof = paymentIntent?.metadataJson?.manualProof;
  const rejectionInfo = paymentIntent?.metadataJson?.manualRejection;
  const payoutAccount = paymentIntent?.metadataJson?.paymentAccount ?? {
    channel:
      booking.event.paymentChannel ?? 'Commercial Bank of Ethiopia (CBE) / Telebirr',
    accountName: booking.event.paymentAccountName ?? 'GatePass Events',
    accountNumber: booking.event.paymentAccountNumber ?? '1000123456789',
  };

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
        {feedback ? (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>{feedback}</Text>
          </View>
        ) : null}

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

          {booking.status === BookingStatus.PAYMENT_FAILED && rejectionInfo ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>Payment rejected: {rejectionInfo.reason}</Text>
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

        {booking.status === BookingStatus.PENDING_PAYMENT ? (
          <View style={styles.payoutCard}>
            <Text style={styles.payoutHeader}>Send Payment To</Text>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Bank / Wallet</Text>
              <Text style={styles.payoutValue}>{payoutAccount.channel}</Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Account Name</Text>
              <Text style={styles.payoutValue}>{payoutAccount.accountName}</Text>
            </View>
            <View style={styles.accountNumberBox}>
              <Text style={styles.accountNumberLabel}>Account Number (long-press to copy)</Text>
              <Text selectable style={styles.accountNumberValue}>
                {payoutAccount.accountNumber}
              </Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Amount to Send</Text>
              <Text style={styles.payoutAmount}>
                {formatMoney(booking.totalMinor, booking.currency)}
              </Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Reference to Quote</Text>
              <Text selectable style={styles.payoutRef}>
                {booking.bookingReference}
              </Text>
            </View>
          </View>
        ) : null}

        {booking.status === BookingStatus.PENDING_PAYMENT && paymentIntent ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Upload Payment Screenshot</Text>
            <Text style={styles.meta}>Payment Ref: {paymentIntent.providerReference}</Text>
            <Text style={styles.instructions}>
              {paymentIntent.metadataJson?.instructions ??
                'After transferring the total amount to the account above, attach your payment screenshot below.'}
            </Text>

            {submittedProof ? (
              <View style={styles.proofBox}>
                <StatusBadge label="RECEIPT SUBMITTED" tone="warning" />
                {submittedProof.transactionReference ? (
                  <Text style={styles.proofMeta}>
                    Tx Ref: {submittedProof.transactionReference}
                  </Text>
                ) : null}
                <Text style={styles.proofMeta}>
                  Uploaded {formatEventDate(submittedProof.submittedAt)} — awaiting organizer verification.
                </Text>
                <Image
                  source={{ uri: submittedProof.proofImageUrl }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            <View style={styles.divider} />
            <Text style={styles.subHeading}>
              {submittedProof ? 'Replace Payment Screenshot' : 'Attach Payment Screenshot'}
            </Text>

            <Input
              label="Transaction / Bank Reference (Optional)"
              placeholder="e.g. FT26350ABCD or Telebirr ref"
              value={txRef}
              onChangeText={setTxRef}
            />
            <Input
              label="Note to Organizer (Optional)"
              placeholder="Paid from my account"
              value={note}
              onChangeText={setNote}
            />

            <Button
              label={pickedImageDataUrl ? 'Change Screenshot' : 'Choose Payment Screenshot'}
              variant="secondary"
              onPress={() => void handlePickScreenshot()}
            />

            {pickedImageDataUrl ? (
              <>
                <Image
                  source={{ uri: pickedImageDataUrl }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
                <Button
                  label="Submit Payment Screenshot"
                  onPress={() => void handleSubmitProof()}
                  loading={actionLoading}
                  style={styles.mtMd}
                />
              </>
            ) : null}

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
                label="Pay & Upload Screenshot"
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
  payoutCard: {
    backgroundColor: '#EEF2FF',
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    gap: spacing.xs,
  },
  payoutHeader: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.navy,
    marginBottom: spacing.xs,
  },
  payoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  payoutLabel: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  payoutValue: { fontSize: 13, color: colors.navy, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  payoutAmount: { fontSize: 16, color: colors.indigo, fontWeight: '800' },
  payoutRef: { fontSize: 14, color: colors.indigo, fontWeight: '800' },
  accountNumberBox: {
    marginVertical: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    alignItems: 'center',
  },
  accountNumberLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  accountNumberValue: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.navy,
    letterSpacing: 1.5,
    marginTop: 4,
  },
  subHeading: { fontSize: 14, fontWeight: '700', color: colors.navy, marginBottom: spacing.sm },
  instructions: { fontSize: 13, color: colors.navy, lineHeight: 20, marginTop: spacing.sm },
  proofBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  proofMeta: { fontSize: 12, color: colors.navy, marginTop: spacing.xs, fontWeight: '500' },
  previewImage: {
    width: '100%',
    height: 220,
    borderRadius: radii.md,
    marginTop: spacing.md,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: colors.border,
  },
  actions: { gap: spacing.sm },
  mtMd: { marginTop: spacing.md },
  successBanner: {
    backgroundColor: '#ECFDF5',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  successText: { color: colors.teal, fontSize: 13, fontWeight: '600' },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: spacing.sm,
  },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600' },
});
