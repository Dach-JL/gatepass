import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { ticketsApi, type AttendeeTicketDetail } from '../../api/endpoints';
import { QrCodeCard } from '../../components/QrCodeCard';
import { ErrorState, LoadingState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { formatEventDate, radii, spacing } from '../../theme/tokens';

interface TicketDetailScreenProps {
  ticketId: string;
  onBack: () => void;
}

export function TicketDetailScreen({ ticketId, onBack }: TicketDetailScreenProps) {
  const { accessToken } = useAuth();
  const [ticket, setTicket] = useState<AttendeeTicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await ticketsApi.getDetail(accessToken, ticketId);
      setTicket(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load ticket.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  if (loading) {
    return <LoadingState message="Loading QR pass..." />;
  }

  if (!ticket) {
    return <ErrorState message={error ?? 'Ticket not found'} onRetry={() => void loadTicket()} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle}>Digital Pass</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.passCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.ref}>{ticket.publicReference}</Text>
            <StatusBadge label={ticket.status} tone={getStatusTone(ticket.status)} />
          </View>

          <Text style={styles.eventTitle}>{ticket.event.title}</Text>
          <Text style={styles.ticketType}>{ticket.ticketType.name}</Text>
          <Text style={styles.meta}>
            {formatEventDate(ticket.event.startsAt)} ({ticket.event.timezone})
          </Text>
          <Text style={styles.meta}>
            {ticket.event.venueName}, {ticket.event.city}
          </Text>

          <View style={styles.divider} />

          {ticket.qrCredential ? (
            <QrCodeCard value={ticket.qrCredential} />
          ) : (
            <View style={styles.inactiveBox}>
              <Text style={styles.inactiveTitle}>QR Credential Inactive</Text>
              <Text style={styles.inactiveBody}>
                {ticket.status === 'CHECKED_IN'
                  ? `Checked in at ${ticket.checkedInAt ? formatEventDate(ticket.checkedInAt) : 'entrance'}.`
                  : `This ticket is in ${ticket.status} state and cannot be scanned for entry.`}
              </Text>
            </View>
          )}

          <View style={styles.securityNote}>
            <Text style={styles.securityNoteText}>
              Keep this QR pass private. Do not share screenshots — each ticket admits one entry.
            </Text>
          </View>
        </View>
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
  navTitle: { fontSize: 16, fontWeight: '700', color: colors.navy },
  navSpacer: { width: 56 },
  content: { padding: spacing.lg },
  passCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontSize: 14, fontWeight: '800', color: colors.indigo },
  eventTitle: { fontSize: 21, fontWeight: '800', color: colors.navy, marginTop: spacing.sm },
  ticketType: { fontSize: 14, fontWeight: '700', color: colors.teal, marginTop: 4 },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  inactiveBox: {
    backgroundColor: colors.background,
    padding: spacing.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  inactiveTitle: { fontSize: 15, fontWeight: '700', color: colors.navy },
  inactiveBody: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 4 },
  securityNote: {
    marginTop: spacing.lg,
    backgroundColor: '#F8FAFC',
    padding: spacing.md,
    borderRadius: radii.sm,
  },
  securityNoteText: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
