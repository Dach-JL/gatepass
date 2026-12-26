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
import { LuxuryMedallion } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { DetailCardSkeleton, SyncingPill } from '../../components/Skeleton';
import { ErrorState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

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
  const { accessToken, user } = useAuth();
  const cacheKey = `booking:detail:${bookingId}`;
  const [booking, setBooking] = useState<BookingDetail | null>(
    () => queryCache.get<BookingDetail>(cacheKey) ?? null,
  );
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(
    () => queryCache.get<BookingDetail>(cacheKey)?.payments?.[0] ?? null,
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [txRef, setTxRef] = useState('');
  const [note, setNote] = useState('');
  const [pickedImageDataUrl, setPickedImageDataUrl] = useState<string | null>(null);

  const loadBooking = useCallback(async () => {
    if (!accessToken) return;
    const cached = queryCache.get<BookingDetail>(cacheKey);
    if (cached) {
      setBooking(cached);
      const cachedPayment = cached.payments?.[0] ?? null;
      if (cachedPayment) setPaymentIntent(cachedPayment);
      setLoading(false);
      setSyncing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await bookingsApi.getById(accessToken, bookingId);
      queryCache.set(cacheKey, data);
      setBooking(data);
      const latestPayment = data.payments?.[0] ?? null;
      if (latestPayment) {
        setPaymentIntent(latestPayment);
        if (latestPayment.metadataJson?.manualProof?.transactionReference) {
          setTxRef(latestPayment.metadataJson.manualProof.transactionReference);
        }
      }
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load booking.');
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [accessToken, bookingId, cacheKey]);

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

    const prevPayment = paymentIntent;
    const prevPicked = pickedImageDataUrl;
    const optimisticProof = {
      submittedBy: user?.id ?? 'attendee',
      submittedAt: new Date().toISOString(),
      transactionReference: txRef.trim() || null,
      note: note.trim() || null,
      proofImageUrl: pickedImageDataUrl,
    };

    // Update UI immediately first, then sync with server
    setPaymentIntent({
      ...paymentIntent,
      metadataJson: {
        ...paymentIntent.metadataJson,
        manualProof: optimisticProof,
      },
    });
    setPickedImageDataUrl(null);
    setFeedback('Payment screenshot submitted. Syncing with organizer queue...');
    setActionLoading(true);
    setError(null);

    try {
      const updated = await paymentsApi.submitProof(accessToken, paymentIntent.id, {
        proofImageUrl: prevPicked,
        transactionReference: txRef.trim() || undefined,
        note: note.trim() || undefined,
      });
      setPaymentIntent(updated);
      if (booking) {
        const nextBooking = { ...booking, payments: [updated] };
        setBooking(nextBooking);
        queryCache.set(cacheKey, nextBooking);
      }
      setFeedback('Payment screenshot submitted. The organizer will review and issue your tickets.');
    } catch (err) {
      setPaymentIntent(prevPayment);
      setPickedImageDataUrl(prevPicked);
      setFeedback(null);
      setError(err instanceof ApiClientError ? err.message : 'Could not upload payment proof.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!accessToken || !booking) return;
    const prevBooking = booking;
    const optimisticBooking: BookingDetail = {
      ...booking,
      status: BookingStatus.CANCELLED,
      cancelledAt: new Date().toISOString(),
    };

    // Update status immediately first, then sync with backend
    setBooking(optimisticBooking);
    queryCache.set(cacheKey, optimisticBooking);
    setActionLoading(true);
    setError(null);

    try {
      await bookingsApi.cancel(accessToken, booking.id, 'Cancelled from mobile app');
      queryCache.invalidatePrefix('bookings:');
      queryCache.invalidatePrefix('events:');
      await loadBooking();
    } catch (err) {
      setBooking(prevBooking);
      queryCache.set(cacheKey, prevBooking);
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel booking.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !booking) {
    return <DetailCardSkeleton />;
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

  const isPending = booking.status === BookingStatus.PENDING_PAYMENT;
  const isConfirmed = booking.status === BookingStatus.CONFIRMED;
  const isPaymentActive = isPending && Boolean(paymentIntent);

  const medallionKind = isConfirmed
    ? 'check'
    : isPaymentActive
      ? 'dots'
      : isPending
        ? 'hourglass'
        : 'alert';

  const heroTitle = isConfirmed
    ? 'Confirmed'
    : isPaymentActive
      ? submittedProof
        ? 'Confirming'
        : 'Awaiting transfer'
      : isPending
        ? 'Held for you'
        : booking.status === BookingStatus.PAYMENT_FAILED
          ? 'Payment failed'
          : 'Reservation closed';

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text style={styles.navEyebrow}>{isPaymentActive ? 'Payment' : 'Your reservation'}</Text>
        <View style={styles.navSpacer}>{syncing ? <SyncingPill /> : null}</View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCenter}>
          <LuxuryMedallion kind={medallionKind} size={84} />
          <Text style={styles.heroTitle}>{heroTitle}</Text>
          <Text style={styles.heroRef}>
            {booking.bookingReference} · {booking.event.title}
          </Text>
          <Text style={styles.heroMeta}>
            {formatEventDate(booking.event.startsAt)} · {booking.event.venueName}, {booking.event.city}
          </Text>
        </View>

        {feedback ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>{feedback}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {isPending && booking.expiresAt ? (
          <View style={styles.expiryBanner}>
            <Text style={styles.expiryLabel}>Reservation held until</Text>
            <Text style={styles.expiryValue}>{formatEventDate(booking.expiresAt)}</Text>
          </View>
        ) : null}

        {booking.status === BookingStatus.PAYMENT_FAILED && rejectionInfo ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>Payment rejected: {rejectionInfo.reason}</Text>
          </View>
        ) : null}

        <View style={styles.summarySection}>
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
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>
              {formatMoney(booking.totalMinor, booking.currency)}
            </Text>
          </View>
        </View>

        {isPending ? (
          <View style={styles.payoutCard}>
            <Text style={styles.payoutHeader}>Send payment to</Text>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Bank / Wallet</Text>
              <Text style={styles.payoutValue}>{payoutAccount.channel}</Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Account name</Text>
              <Text style={styles.payoutValue}>{payoutAccount.accountName}</Text>
            </View>
            <View style={styles.accountNumberBox}>
              <Text style={styles.accountNumberLabel}>Account number (long-press to copy)</Text>
              <Text selectable style={styles.accountNumberValue}>
                {payoutAccount.accountNumber}
              </Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Amount to send</Text>
              <Text style={styles.payoutAmount}>
                {formatMoney(booking.totalMinor, booking.currency)}
              </Text>
            </View>
            <View style={styles.payoutRow}>
              <Text style={styles.payoutLabel}>Reference to quote</Text>
              <Text selectable style={styles.payoutRef}>
                {booking.bookingReference}
              </Text>
            </View>
          </View>
        ) : null}

        {isPending && paymentIntent ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment screenshot</Text>
            <Text style={styles.meta}>Payment Ref: {paymentIntent.providerReference}</Text>
            <Text style={styles.instructions}>
              {paymentIntent.metadataJson?.instructions ??
                'After transferring the total amount to the account above, attach your receipt screenshot below.'}
            </Text>

            {submittedProof ? (
              <View style={styles.proofBox}>
                <View style={styles.proofHeaderRow}>
                  <Text style={styles.proofBadgeLabel}>Receipt status</Text>
                  <StatusBadge label="RECEIPT SUBMITTED" tone="warning" />
                </View>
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
              {submittedProof ? 'Replace payment screenshot' : 'Attach payment screenshot'}
            </Text>
            <Input
              label="Transaction / bank reference (optional)"
              placeholder="e.g. FT26350ABCD or Telebirr ref"
              value={txRef}
              onChangeText={setTxRef}
            />
            <Input
              label="Note to organizer (optional)"
              placeholder="Paid from my account"
              value={note}
              onChangeText={setNote}
            />

            <Button
              label={pickedImageDataUrl ? 'Change screenshot' : 'Choose payment screenshot'}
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
                  label="Submit payment screenshot"
                  onPress={() => void handleSubmitProof()}
                  loading={actionLoading}
                  style={styles.mtMd}
                />
              </>
            ) : null}

            <Button
              label="Check status"
              variant="secondary"
              onPress={() => void loadBooking()}
              style={styles.mtMd}
            />
          </View>
        ) : null}

        {isConfirmed ? (
          <Button label="Open my invitations" onPress={onOpenTickets} />
        ) : null}

        {isPending ? (
          <View style={styles.actions}>
            {!paymentIntent ? (
              <Button
                label="Continue to payment"
                onPress={() => void handleInitiatePayment()}
                loading={actionLoading}
              />
            ) : null}
            <Button
              label="Cancel reservation"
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
  navEyebrow: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.6,
    color: colors.gold,
  },
  navSpacer: { width: 32, alignItems: 'flex-end' },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  heroCenter: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: 6,
  },
  heroTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 34,
    lineHeight: 40,
    color: colors.ivory,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  heroRef: {
    fontSize: 14,
    color: colors.gold,
    fontWeight: '600',
    textAlign: 'center',
  },
  heroMeta: {
    fontSize: 13,
    color: colors.mutedSage,
    textAlign: 'center',
  },
  infoBanner: {
    backgroundColor: 'rgba(223, 193, 120, 0.12)',
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  infoBannerText: { color: colors.goldLight, fontSize: 13, lineHeight: 19 },
  errorBanner: {
    backgroundColor: 'rgba(217, 108, 108, 0.14)',
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  errorText: { color: '#F5B8B8', fontSize: 13 },
  expiryBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surfaceInput,
  },
  expiryLabel: { fontSize: 12, color: colors.mutedSage },
  expiryValue: { fontSize: 12, fontWeight: '600', color: colors.goldLight },
  summarySection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  lineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  lineLabel: { fontSize: 14, color: colors.mutedSage },
  lineValue: { fontSize: 14, fontWeight: '500', color: colors.ivory },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  totalLabel: {
    fontFamily: fonts.serifRegular,
    fontSize: 20,
    color: colors.ivory,
  },
  totalValue: {
    fontFamily: fonts.serifMedium,
    fontSize: 22,
    color: colors.gold,
  },
  payoutCard: {
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    gap: spacing.sm,
  },
  payoutHeader: {
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    color: colors.gold,
  },
  payoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  payoutLabel: { fontSize: 13, color: colors.mutedSage },
  payoutValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ivory,
    textAlign: 'right',
    flexShrink: 1,
  },
  accountNumberBox: {
    backgroundColor: colors.obsidianBottom,
    borderRadius: radii.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  accountNumberLabel: { fontSize: 11, color: colors.mutedSage },
  accountNumberValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.goldLight,
    letterSpacing: 0.8,
    marginTop: 4,
  },
  payoutAmount: { fontSize: 16, fontWeight: '700', color: colors.gold },
  payoutRef: { fontSize: 13, fontWeight: '700', color: colors.ivory },
  card: {
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    color: colors.ivory,
  },
  subHeading: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.gold,
    marginBottom: 4,
  },
  meta: { fontSize: 12, color: colors.mutedSage },
  instructions: { fontSize: 13, color: colors.ivory, lineHeight: 19 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
    marginVertical: spacing.xs,
  },
  proofBox: {
    backgroundColor: colors.obsidianBottom,
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  proofHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  proofBadgeLabel: { fontSize: 12, color: colors.mutedSage },
  proofMeta: { fontSize: 12, color: colors.ivory },
  previewImage: {
    width: '100%',
    height: 190,
    borderRadius: radii.sm,
    backgroundColor: colors.obsidianBottom,
    marginTop: spacing.xs,
  },
  mtMd: { marginTop: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
});
