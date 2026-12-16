import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import {
  organizerApi,
  type EventAnalyticsResponse,
  type EventStaffAssignment,
  type OrganizerEventItem,
} from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatMoney, radii, spacing } from '../../theme/tokens';

type ManageTab = 'overview' | 'tickets' | 'staff' | 'analytics';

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

  // Staff state
  const [staffList, setStaffList] = useState<EventStaffAssignment[]>([]);
  const [staffEmail, setStaffEmail] = useState('');

  // Analytics state
  const [analytics, setAnalytics] = useState<EventAnalyticsResponse | null>(null);
  const [loadingTab, setLoadingTab] = useState(false);

  // Cancel & Manual payment reconciliation
  const [cancelReason, setCancelReason] = useState('');
  const [paymentId, setPaymentId] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [confirmReason, setConfirmReason] = useState('Verified payment receipt');

  const loadStaff = useCallback(async () => {
    if (!accessToken) return;
    setLoadingTab(true);
    try {
      const data = await organizerApi.listStaff(accessToken, event.id);
      setStaffList(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load staff.');
    } finally {
      setLoadingTab(false);
    }
  }, [accessToken, event.id]);

  const loadAnalytics = useCallback(async () => {
    if (!accessToken) return;
    setLoadingTab(true);
    try {
      const data = await organizerApi.getAnalytics(accessToken, event.id);
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load analytics.');
    } finally {
      setLoadingTab(false);
    }
  }, [accessToken, event.id]);

  useEffect(() => {
    setError(null);
    setFeedback(null);
    if (subTab === 'staff') void loadStaff();
    if (subTab === 'analytics') void loadAnalytics();
  }, [subTab, loadStaff, loadAnalytics]);

  const handlePublish = async () => {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await organizerApi.publishEvent(accessToken, event.id);
      setStatus(updated.status);
      setFeedback('Event published and is now live in public discovery!');
    } catch (err) {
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
    setBusy(true);
    setError(null);
    try {
      const updated = await organizerApi.cancelEvent(accessToken, event.id, cancelReason.trim());
      setStatus(updated.status);
      setFeedback('Event cancelled and ticket sales paused.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel event.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTicketType = async () => {
    if (!accessToken) return;
    const priceMinor = Math.round(Number(ttPriceMajor) * 100);
    const quantityTotal = Number(ttQty);
    if (!ttName.trim() || Number.isNaN(priceMinor) || priceMinor < 0 || !Number.isInteger(quantityTotal) || quantityTotal < 1) {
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
      setFeedback(`Added ticket type "${ttName.trim()}".`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not add ticket type.');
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
      setFeedback('Staff member assigned.');
      await loadStaff();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not assign staff.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeStaff = async (userId: string) => {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    try {
      await organizerApi.revokeStaff(accessToken, event.id, userId);
      await loadStaff();
    } catch (err) {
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
      setFeedback(`Payment confirmed! Issued ${res.issuedTicketCount} ticket(s).`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not confirm payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {event.title}
        </Text>
        <StatusBadge label={status} tone={getStatusTone(status)} />
      </View>

      <View style={styles.tabRow}>
        {(['overview', 'tickets', 'staff', 'analytics'] as const).map((t) => (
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

        {subTab === 'overview' ? (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Lifecycle Controls</Text>
              {status === 'DRAFT' ? (
                <Button
                  label="Publish Event"
                  onPress={() => void handlePublish()}
                  loading={busy}
                />
              ) : null}
              {status === 'PUBLISHED' ? (
                <>
                  <Input
                    label="Cancellation Reason"
                    placeholder="Reason for cancelling this event..."
                    value={cancelReason}
                    onChangeText={setCancelReason}
                  />
                  <Button
                    label="Cancel Event"
                    variant="danger"
                    onPress={() => void handleCancelEvent()}
                    loading={busy}
                  />
                </>
              ) : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Manual Payment Confirmation</Text>
              <Text style={styles.helper}>
                Confirm a pending manual payment with audited evidence to issue QR tickets.
              </Text>
              <Input label="Payment ID" value={paymentId} onChangeText={setPaymentId} />
              <Input
                label="Evidence / Receipt Reference"
                placeholder="BANK-TXN-..."
                value={evidenceRef}
                onChangeText={setEvidenceRef}
              />
              <Input label="Reason" value={confirmReason} onChangeText={setConfirmReason} />
              <Button
                label="Confirm Payment & Issue Tickets"
                onPress={() => void handleManualConfirm()}
                loading={busy}
              />
            </View>
          </>
        ) : null}

        {subTab === 'tickets' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Add Ticket Category</Text>
            <Input label="Category Name" value={ttName} onChangeText={setTtName} />
            <Input
              label="Price (Major units, e.g. 500 for 500 ETB, 0 for Free)"
              value={ttPriceMajor}
              onChangeText={setTtPriceMajor}
              keyboardType="decimal-pad"
            />
            <Input label="Currency (ISO 3-letter)" value={ttCurrency} onChangeText={setTtCurrency} />
            <Input
              label="Total Quantity"
              value={ttQty}
              onChangeText={setTtQty}
              keyboardType="number-pad"
            />
            <Button
              label="Add Ticket Type"
              onPress={() => void handleAddTicketType()}
              loading={busy}
            />
          </View>
        ) : null}

        {subTab === 'staff' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Assign Entry Staff</Text>
            <Input
              label="Staff User Email"
              placeholder="staff@gatepass.local"
              value={staffEmail}
              onChangeText={setStaffEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <Button
              label="Assign Staff"
              onPress={() => void handleAssignStaff()}
              loading={busy}
            />

            <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>
              Active Assigned Staff ({staffList.length})
            </Text>
            {loadingTab ? (
              <LoadingState message="Loading staff..." />
            ) : staffList.length === 0 ? (
              <Text style={styles.helper}>No entry staff assigned yet.</Text>
            ) : (
              staffList.map((s) => (
                <View key={s.id} style={styles.staffRow}>
                  <View style={{ flex: 1 }}>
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
          loadingTab || !analytics ? (
            <LoadingState message="Loading analytics..." />
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Attendance & Sales Summary</Text>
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
                  <Text style={[styles.metricVal, { color: colors.teal }]}>
                    {analytics.attendance.totalCheckIns}
                  </Text>
                  <Text style={styles.metricLbl}>Checked In</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={[styles.metricVal, { color: colors.indigo }]}>
                    {analytics.attendance.attendanceRatePercent}%
                  </Text>
                  <Text style={styles.metricLbl}>Attendance</Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>
                Ticket Categories
              </Text>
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
    gap: spacing.sm,
  },
  backBtn: { paddingVertical: 4 },
  backText: { fontSize: 15, fontWeight: '600', color: colors.indigo },
  navTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.navy },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  subTab: { flex: 1, paddingVertical: spacing.md, alignItems: 'center' },
  subTabActive: { borderBottomWidth: 2, borderColor: colors.indigo },
  subTabText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  subTabTextActive: { color: colors.indigo, fontWeight: '700' },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.navy, marginBottom: spacing.sm },
  helper: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.sm },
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
  },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600' },
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  staffName: { fontSize: 14, fontWeight: '700', color: colors.navy },
  revokeBtn: { minHeight: 36, paddingHorizontal: spacing.md, paddingVertical: 4 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metricBox: {
    width: '48%',
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  metricVal: { fontSize: 22, fontWeight: '800', color: colors.navy },
  metricLbl: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  ttRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
});
