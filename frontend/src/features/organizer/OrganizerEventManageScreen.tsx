import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  organizerApi,
  type EventAnalyticsResponse,
  type EventStaffAssignment,
  type OrganizerEventItem,
  type OrganizerEventPayment,
} from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { ListRowsSkeleton, OrganizerDashboardSkeleton, SyncingPill } from '../../components/Skeleton';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import { fonts, formatEventDate, formatMoney, radii, spacing } from '../../theme/tokens';

type ManageTab = 'overview' | 'payments' | 'tickets' | 'staff' | 'analytics';

interface OrganizerEventManageScreenProps {
  event: OrganizerEventItem;
  onBack: () => void;
}

export function OrganizerEventManageScreen({ event, onBack }: OrganizerEventManageScreenProps) {
  const { accessToken } = useAuth();
  const [subTab, setSubTab] = useState<ManageTab>('overview');
  const [status, setStatus] = useState(event.status);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Ticket type form
  const [ttName, setTtName] = useState('General Admission');
  const [ttPriceMajor, setTtPriceMajor] = useState('0');
  const [ttCurrency, setTtCurrency] = useState('ETB');
  const [ttQty, setTtQty] = useState('100');

  // Payments review queue
  const paymentsCacheKey = `org:payments:${event.id}`;
  const [payments, setPayments] = useState<OrganizerEventPayment[]>(
    () => queryCache.get<OrganizerEventPayment[]>(paymentsCacheKey) ?? [],
  );

  // Staff state
  const staffCacheKey = `org:staff:${event.id}`;
  const [staffList, setStaffList] = useState<EventStaffAssignment[]>(
    () => queryCache.get<EventStaffAssignment[]>(staffCacheKey) ?? [],
  );
  const [staffEmail, setStaffEmail] = useState('');

  // Analytics state
  const analyticsCacheKey = `org:analytics:${event.id}`;
  const [analytics, setAnalytics] = useState<EventAnalyticsResponse | null>(
    () => queryCache.get<EventAnalyticsResponse>(analyticsCacheKey) ?? null,
  );
  const [loadingTab, setLoadingTab] = useState(false);
  const [syncingTab, setSyncingTab] = useState(false);

  // Cancel, payout account & manual fallback
  const [cancelReason, setCancelReason] = useState('');
  const [payoutChannel, setPayoutChannel] = useState(
    event.paymentChannel ?? 'Commercial Bank of Ethiopia (CBE) / Telebirr',
  );
  const [payoutAccountName, setPayoutAccountName] = useState(event.paymentAccountName ?? '');
  const [payoutAccountNumber, setPayoutAccountNumber] = useState(event.paymentAccountNumber ?? '');
  const [paymentId, setPaymentId] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [confirmReason, setConfirmReason] = useState('Verified payment receipt');

  const loadPayments = useCallback(async () => {
    if (!accessToken) return;
    const cached = queryCache.get<OrganizerEventPayment[]>(paymentsCacheKey);
    if (cached) {
      setPayments(cached);
      setSyncingTab(true);
    } else {
      setLoadingTab(true);
    }
    try {
      const data = await organizerApi.listEventPayments(accessToken, event.id);
      queryCache.set(paymentsCacheKey, data);
      setPayments(data);
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load payments.');
      }
    } finally {
      setLoadingTab(false);
      setSyncingTab(false);
    }
  }, [accessToken, event.id, paymentsCacheKey]);

  const loadStaff = useCallback(async () => {
    if (!accessToken) return;
    const cached = queryCache.get<EventStaffAssignment[]>(staffCacheKey);
    if (cached) {
      setStaffList(cached);
      setSyncingTab(true);
    } else {
      setLoadingTab(true);
    }
    try {
      const data = await organizerApi.listStaff(accessToken, event.id);
      queryCache.set(staffCacheKey, data);
      setStaffList(data);
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load staff.');
      }
    } finally {
      setLoadingTab(false);
      setSyncingTab(false);
    }
  }, [accessToken, event.id, staffCacheKey]);

  const loadAnalytics = useCallback(async () => {
    if (!accessToken) return;
    const cached = queryCache.get<EventAnalyticsResponse>(analyticsCacheKey);
    if (cached) {
      setAnalytics(cached);
      setSyncingTab(true);
    } else {
      setLoadingTab(true);
    }
    try {
      const data = await organizerApi.getAnalytics(accessToken, event.id);
      queryCache.set(analyticsCacheKey, data);
      setAnalytics(data);
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load analytics.');
      }
    } finally {
      setLoadingTab(false);
      setSyncingTab(false);
    }
  }, [accessToken, analyticsCacheKey, event.id]);

  useEffect(() => {
    setError(null);
    setFeedback(null);
    if (subTab === 'payments') void loadPayments();
    if (subTab === 'staff') void loadStaff();
    if (subTab === 'analytics') void loadAnalytics();
  }, [subTab, loadPayments, loadStaff, loadAnalytics]);

  const handlePublish = async () => {
    if (!accessToken) return;
    const prevStatus = status;
    setStatus('PUBLISHED');
    setFeedback('Event published. Syncing with discovery...');
    setBusy(true);
    setError(null);
    try {
      const updated = await organizerApi.publishEvent(accessToken, event.id);
      setStatus(updated.status);
      queryCache.invalidate('org:events');
      queryCache.invalidatePrefix('events:');
      setFeedback('Event published and is now live in public discovery.');
    } catch (err) {
      setStatus(prevStatus);
      setFeedback(null);
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        setError(`${err.message}: ${(err.details as string[]).join('; ')}`);
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Could not publish event.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCancelEvent = async () => {
    if (!accessToken || cancelReason.trim().length < 5) {
      setError('Enter a cancellation reason (at least 5 characters).');
      return;
    }
    const prevStatus = status;
    setStatus('CANCELLED');
    setFeedback('Event cancelled. Syncing...');
    setBusy(true);
    setError(null);
    try {
      const updated = await organizerApi.cancelEvent(accessToken, event.id, cancelReason.trim());
      setStatus(updated.status);
      queryCache.invalidate('org:events');
      queryCache.invalidatePrefix('events:');
      setFeedback('Event cancelled and ticket sales paused.');
    } catch (err) {
      setStatus(prevStatus);
      setFeedback(null);
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel event.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePayoutAccount = async () => {
    if (!accessToken) return;
    if (!payoutAccountNumber.trim() || !payoutAccountName.trim()) {
      setError('Enter both account name and account number for attendee transfers.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await organizerApi.updateEvent(accessToken, event.id, {
        paymentChannel: payoutChannel.trim(),
        paymentAccountName: payoutAccountName.trim(),
        paymentAccountNumber: payoutAccountNumber.trim(),
      });
      setFeedback('Payout account updated. Guests will now see this account number.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update payout account.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTicketType = async () => {
    if (!accessToken) return;
    const priceMinor = Math.round(Number(ttPriceMajor) * 100);
    const quantityTotal = Number(ttQty);
    if (
      !ttName.trim() ||
      Number.isNaN(priceMinor) ||
      priceMinor < 0 ||
      !Number.isInteger(quantityTotal) ||
      quantityTotal < 1
    ) {
      setError('Enter valid ticket name, non-negative price, and positive quantity.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await organizerApi.createTicketType(accessToken, event.id, {
        name: ttName.trim(),
        priceMinor,
        currency: ttCurrency.trim().toUpperCase(),
        quantityTotal,
      });
      setFeedback(`Added ticket category "${ttName.trim()}".`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not add ticket type.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveQueuePayment = async (p: OrganizerEventPayment) => {
    if (!accessToken) return;
    const prevPayments = payments;
    const nextPayments = payments.map((item) =>
      item.id === p.id ? { ...item, status: 'SUCCEEDED' } : item,
    );
    // Update UI immediately first, then sync with backend
    setPayments(nextPayments);
    queryCache.set(paymentsCacheKey, nextPayments);
    setFeedback(`Approved ${p.booking.bookingReference}. Syncing issued tickets...`);
    setBusy(true);
    setError(null);
    try {
      const evidence =
        p.metadataJson?.manualProof?.transactionReference ||
        p.providerReference ||
        p.booking.bookingReference;
      const res = await organizerApi.manualConfirmPayment(
        accessToken,
        p.id,
        evidence,
        'Verified attendee payment screenshot',
      );
      setFeedback(
        `Approved ${p.booking.bookingReference}. Issued ${res.issuedTicketCount} QR ticket(s).`,
      );
      queryCache.invalidatePrefix('bookings:');
      queryCache.invalidatePrefix('tickets:');
      await loadPayments();
    } catch (err) {
      setPayments(prevPayments);
      queryCache.set(paymentsCacheKey, prevPayments);
      setFeedback(null);
      setError(err instanceof ApiClientError ? err.message : 'Could not approve payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectQueuePayment = async (p: OrganizerEventPayment) => {
    if (!accessToken) return;
    const prevPayments = payments;
    const nextPayments = payments.map((item) =>
      item.id === p.id ? { ...item, status: 'FAILED' } : item,
    );
    // Update UI immediately first, then sync with backend
    setPayments(nextPayments);
    queryCache.set(paymentsCacheKey, nextPayments);
    setFeedback(`Rejected ${p.booking.bookingReference}. Releasing reserved places...`);
    setBusy(true);
    setError(null);
    try {
      await organizerApi.manualRejectPayment(
        accessToken,
        p.id,
        'Payment receipt could not be verified by organizer',
      );
      setFeedback(`Rejected ${p.booking.bookingReference} and released reserved tickets.`);
      queryCache.invalidatePrefix('bookings:');
      await loadPayments();
    } catch (err) {
      setPayments(prevPayments);
      queryCache.set(paymentsCacheKey, prevPayments);
      setFeedback(null);
      setError(err instanceof ApiClientError ? err.message : 'Could not reject payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignStaff = async () => {
    if (!accessToken || !staffEmail.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await organizerApi.assignStaff(accessToken, event.id, staffEmail.trim());
      setStaffEmail('');
      setFeedback('Entry staff assigned.');
      await loadStaff();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not assign staff.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeStaff = async (userId: string) => {
    if (!accessToken) return;
    const prevStaff = staffList;
    const nextStaff = staffList.filter((s) => s.userId !== userId);
    // Update UI immediately first, then sync
    setStaffList(nextStaff);
    queryCache.set(staffCacheKey, nextStaff);
    setBusy(true);
    setError(null);
    try {
      await organizerApi.revokeStaff(accessToken, event.id, userId);
      await loadStaff();
    } catch (err) {
      setStaffList(prevStaff);
      queryCache.set(staffCacheKey, prevStaff);
      setError(err instanceof ApiClientError ? err.message : 'Could not revoke staff.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualConfirm = async () => {
    if (!accessToken || !paymentId.trim() || !evidenceRef.trim()) {
      setError('Enter Payment ID and Evidence Reference.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await organizerApi.manualConfirmPayment(
        accessToken,
        paymentId.trim(),
        evidenceRef.trim(),
        confirmReason.trim() || 'Verified manual payment',
      );
      setPaymentId('');
      setEvidenceRef('');
      setFeedback(`Payment confirmed. Issued ${res.issuedTicketCount} ticket(s).`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not confirm payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {event.title}
        </Text>
        {syncingTab ? <SyncingPill /> : null}
        <StatusBadge label={status} tone={getStatusTone(status)} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabScroll}
        contentContainerStyle={styles.tabRow}
      >
        {(['overview', 'payments', 'tickets', 'staff', 'analytics'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setSubTab(t)}
            style={[styles.subTab, subTab === t && styles.subTabActive]}
          >
            <Text style={[styles.subTabText, subTab === t && styles.subTabTextActive]}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

        {subTab === 'overview' ? (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Lifecycle controls</Text>
              {status === 'DRAFT' ? (
                <Button
                  label="Publish event"
                  onPress={() => void handlePublish()}
                  loading={busy}
                />
              ) : null}
              {status === 'PUBLISHED' ? (
                <>
                  <Input
                    label="Cancellation reason"
                    placeholder="Reason for cancelling this event..."
                    value={cancelReason}
                    onChangeText={setCancelReason}
                  />
                  <Button
                    label="Cancel event"
                    variant="danger"
                    onPress={() => void handleCancelEvent()}
                    loading={busy}
                  />
                </>
              ) : (
                status !== 'DRAFT' && (
                  <Text style={styles.helper}>Event is currently in {status.toLowerCase()} state.</Text>
                )
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Attendee payment account</Text>
              <Text style={styles.helper}>
                Displayed to attendees when paying via bank transfer or Telebirr.
              </Text>
              <Input
                label="Bank / Wallet"
                value={payoutChannel}
                onChangeText={setPayoutChannel}
              />
              <Input
                label="Account holder name"
                placeholder="e.g. Addis Events Collective"
                value={payoutAccountName}
                onChangeText={setPayoutAccountName}
              />
              <Input
                label="Account number / phone"
                placeholder="e.g. 1000123456789"
                value={payoutAccountNumber}
                onChangeText={setPayoutAccountNumber}
              />
              <Button
                label="Save payout account"
                onPress={() => void handleSavePayoutAccount()}
                loading={busy}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Direct confirmation by ID</Text>
              <Text style={styles.helper}>
                Use the Payments tab to inspect receipt screenshots, or confirm a payment ID directly.
              </Text>
              <Input label="Payment ID" value={paymentId} onChangeText={setPaymentId} />
              <Input
                label="Evidence / receipt reference"
                placeholder="BANK-TXN-..."
                value={evidenceRef}
                onChangeText={setEvidenceRef}
              />
              <Input label="Reason" value={confirmReason} onChangeText={setConfirmReason} />
              <Button
                label="Confirm payment & issue tickets"
                onPress={() => void handleManualConfirm()}
                loading={busy}
              />
            </View>
          </>
        ) : null}

        {subTab === 'payments' ? (
          loadingTab && payments.length === 0 ? (
            <ListRowsSkeleton rows={3} />
          ) : (
            <View style={styles.stackMd}>
              <Button
                label="Refresh payments"
                variant="secondary"
                onPress={() => void loadPayments()}
              />
              {payments.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.helper}>
                    No payment attempts yet. When attendees book paid tickets and attach screenshots, they appear here.
                  </Text>
                </View>
              ) : (
                payments.map((p) => {
                  const proof = p.metadataJson?.manualProof;
                  return (
                    <View key={p.id} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.ref}>{p.booking.bookingReference}</Text>
                        <StatusBadge label={p.status} tone={getStatusTone(p.status)} />
                      </View>
                      <Text style={styles.staffName}>
                        {p.booking.attendee.displayName} · {formatMoney(p.amountMinor, p.currency)}
                      </Text>
                      <Text style={styles.helper}>{p.booking.attendee.email}</Text>
                      {p.providerReference ? (
                        <Text style={styles.helper}>Ref: {p.providerReference}</Text>
                      ) : null}

                      {proof ? (
                        <View style={styles.proofBox}>
                          <Text style={styles.proofBadge}>Screenshot attached</Text>
                          {proof.transactionReference ? (
                            <Text style={styles.proofText}>
                              Tx Ref: {proof.transactionReference}
                            </Text>
                          ) : null}
                          {proof.note ? (
                            <Text style={styles.proofText}>Note: {proof.note}</Text>
                          ) : null}
                          <Text style={styles.helper}>
                            Submitted {formatEventDate(proof.submittedAt)}
                          </Text>
                          <Image
                            source={{ uri: proof.proofImageUrl }}
                            style={styles.proofImage}
                            resizeMode="contain"
                          />
                        </View>
                      ) : (
                        <Text style={styles.helper}>No screenshot uploaded yet.</Text>
                      )}

                      {p.status === 'PENDING' ? (
                        <View style={styles.reviewActions}>
                          <Button
                            label="Approve & issue"
                            onPress={() => void handleApproveQueuePayment(p)}
                            loading={busy}
                            style={styles.flexOne}
                          />
                          <Button
                            label="Reject"
                            variant="danger"
                            onPress={() => void handleRejectQueuePayment(p)}
                            loading={busy}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}
            </View>
          )
        ) : null}

        {subTab === 'tickets' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>New ticket category</Text>
            <Input label="Category name" value={ttName} onChangeText={setTtName} />
            <Input
              label="Price (Major units, e.g. 500 for 500 ETB, 0 for Free)"
              value={ttPriceMajor}
              onChangeText={setTtPriceMajor}
              keyboardType="decimal-pad"
            />
            <Input label="Currency (ISO 3-letter)" value={ttCurrency} onChangeText={setTtCurrency} />
            <Input
              label="Total quantity"
              value={ttQty}
              onChangeText={setTtQty}
              keyboardType="number-pad"
            />
            <Button
              label="Add ticket category"
              onPress={() => void handleAddTicketType()}
              loading={busy}
            />
          </View>
        ) : null}

        {subTab === 'staff' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Assign entry staff</Text>
            <Input
              label="Staff user email"
              placeholder="staff@gatepass.local"
              value={staffEmail}
              onChangeText={setStaffEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <Button
              label="Assign staff"
              onPress={() => void handleAssignStaff()}
              loading={busy}
            />

            <Text style={[styles.sectionTitle, styles.mtLg]}>
              Active assigned staff ({staffList.length})
            </Text>
            {loadingTab && staffList.length === 0 ? (
              <ListRowsSkeleton rows={3} />
            ) : staffList.length === 0 ? (
              <Text style={styles.helper}>No entry staff assigned yet.</Text>
            ) : (
              staffList.map((s) => (
                <View key={s.id} style={styles.staffRow}>
                  <View style={styles.flexOne}>
                    <Text style={styles.staffName}>{s.user.displayName}</Text>
                    <Text style={styles.helper}>{s.user.email}</Text>
                  </View>
                  <Button
                    label="Revoke"
                    variant="danger"
                    onPress={() => void handleRevokeStaff(s.userId)}
                    style={styles.revokeBtn}
                  />
                </View>
              ))
            )}
          </View>
        ) : null}

        {subTab === 'analytics' ? (
          (loadingTab && !analytics) || !analytics ? (
            <OrganizerDashboardSkeleton />
          ) : (
            <View style={styles.stackMd}>
              <Text style={styles.sectionTitle}>Attendance & sales summary</Text>
              <View style={styles.metricsGrid}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricVal}>{analytics.inventory.totalSold}</Text>
                  <Text style={styles.metricLbl}>Sold</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricVal}>{analytics.inventory.totalRemaining}</Text>
                  <Text style={styles.metricLbl}>Remaining</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={[styles.metricVal, styles.goldMetric]}>
                    {analytics.attendance.totalCheckIns}
                  </Text>
                  <Text style={styles.metricLbl}>Checked in</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={[styles.metricVal, styles.goldMetric]}>
                    {analytics.attendance.attendanceRatePercent}%
                  </Text>
                  <Text style={styles.metricLbl}>Attendance</Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, styles.mtLg]}>Ticket categories</Text>
              {analytics.ticketTypes.map((tt) => (
                <View key={tt.id} style={styles.ttRow}>
                  <Text style={styles.staffName}>{tt.name}</Text>
                  <Text style={styles.helper}>
                    Sold {tt.quantitySold}/{tt.quantityTotal} · Reserved {tt.quantityReserved} ·{' '}
                    {formatMoney(tt.grossSoldMinor, tt.currency)}
                  </Text>
                </View>
              ))}
            </View>
          )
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  backBtn: { paddingVertical: 4, paddingRight: 8 },
  backArrow: { fontSize: 22, color: colors.gold },
  navTitle: {
    flex: 1,
    fontFamily: fonts.serifRegular,
    fontSize: 22,
    color: colors.ivory,
  },
  tabScroll: {
    flexGrow: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
  },
  subTab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  subTabActive: {
    borderBottomWidth: 2,
    borderColor: colors.gold,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.mutedSage,
  },
  subTabTextActive: {
    color: colors.goldLight,
    fontWeight: '600',
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  stackMd: { gap: spacing.md },
  flexOne: { flex: 1 },
  mtLg: { marginTop: spacing.lg },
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
    fontSize: 23,
    color: colors.ivory,
  },
  helper: {
    fontSize: 13,
    color: colors.mutedSage,
    lineHeight: 19,
  },
  infoBanner: {
    backgroundColor: 'rgba(223, 193, 120, 0.12)',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  infoBannerText: { color: colors.goldLight, fontSize: 13 },
  errorBanner: {
    backgroundColor: 'rgba(217, 108, 108, 0.14)',
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: { color: '#F5B8B8', fontSize: 13 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ref: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.gold,
    letterSpacing: 0.6,
  },
  staffName: {
    fontFamily: fonts.serifRegular,
    fontSize: 20,
    color: colors.ivory,
  },
  proofBox: {
    backgroundColor: colors.obsidianBottom,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radii.sm,
    padding: spacing.md,
    gap: 4,
  },
  proofBadge: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.gold,
  },
  proofText: { fontSize: 12, color: colors.ivory },
  proofImage: {
    width: '100%',
    height: 190,
    borderRadius: radii.sm,
    marginTop: spacing.xs,
  },
  reviewActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  revokeBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricBox: {
    width: '48%',
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
  },
  metricVal: {
    fontFamily: fonts.serifMedium,
    fontSize: 28,
    color: colors.ivory,
  },
  goldMetric: {
    color: colors.gold,
  },
  metricLbl: {
    fontSize: 12,
    color: colors.mutedSage,
    marginTop: 2,
  },
  ttRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: 4,
  },
});
