import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { ticketsApi, type AttendeeTicketDetail } from '../../api/endpoints';
import { LuxuryMedallion } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { QrCodeCard } from '../../components/QrCodeCard';
import { DetailCardSkeleton, SyncingPill } from '../../components/Skeleton';
import { ErrorState } from '../../components/StateView';
import { getStatusTone, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { queryCache } from '../../storage/query-cache';
import { colors } from '../../theme/colors';
import {
  fonts,
  formatEventDate,
  formatShortDate,
  formatTimeOnly,
  radii,
  spacing,
} from '../../theme/tokens';

interface TicketDetailScreenProps {
  ticketId: string;
  onBack: () => void;
}

export function TicketDetailScreen({ ticketId, onBack }: TicketDetailScreenProps) {
  const { accessToken } = useAuth();
  const cacheKey = `ticket:detail:${ticketId}`;
  const [ticket, setTicket] = useState<AttendeeTicketDetail | null>(
    () => queryCache.get<AttendeeTicketDetail>(cacheKey) ?? null,
  );
  const [loading, setLoading] = useState(() => !queryCache.get(cacheKey));
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    if (!accessToken) return;
    const cached = queryCache.get<AttendeeTicketDetail>(cacheKey);
    if (cached) {
      setTicket(cached);
      setLoading(false);
      setSyncing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await ticketsApi.getDetail(accessToken, ticketId);
      queryCache.set(cacheKey, data);
      setTicket(data);
    } catch (err) {
      if (!cached) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load ticket.');
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [accessToken, cacheKey, ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  if (loading && !ticket) {
    return <DetailCardSkeleton />;
  }

  if (!ticket) {
    return <ErrorState message={error ?? 'Ticket not found'} onRetry={() => void loadTicket()} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <View style={styles.navCenter}>
          <Text style={styles.navEyebrow}>Your invitation</Text>
          {syncing ? <SyncingPill /> : null}
        </View>
        <StatusBadge label={ticket.status} tone={getStatusTone(ticket.status)} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {ticket.qrCredential ? (
          <QrCodeCard
            value={ticket.qrCredential}
            eventTitle={ticket.event.title}
            dateLabel={formatShortDate(ticket.event.startsAt)}
            doorsLabel={formatTimeOnly(ticket.event.startsAt)}
            entryLabel={ticket.ticketType.name}
            referenceLabel={`${ticket.publicReference} · ${ticket.event.venueName}`}
            caption="Admits one guest, once. Keep private."
          />
        ) : (
          <View style={styles.inactiveCard}>
            <LuxuryMedallion
              kind={ticket.status === 'CHECKED_IN' ? 'check' : 'alert'}
              size={76}
            />
            <Text style={styles.inactiveTitle}>{ticket.event.title}</Text>
            <Text style={styles.inactiveSubtitle}>{ticket.ticketType.name}</Text>
            <Text style={styles.inactiveBody}>
              {ticket.status === 'CHECKED_IN'
                ? `Checked in at ${ticket.checkedInAt ? formatEventDate(ticket.checkedInAt) : 'entrance'}.`
                : `This invitation is ${ticket.status.toLowerCase()} and cannot be scanned for entry.`}
            </Text>
            <Text style={styles.inactiveRef}>{ticket.publicReference}</Text>
          </View>
        )}

        <Button
          label="Back to invitations"
          variant="secondary"
          onPress={onBack}
          style={styles.backAction}
        />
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
  navCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  navEyebrow: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.gold,
    letterSpacing: 0.4,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  inactiveCard: {
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  inactiveTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 26,
    color: colors.ivory,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  inactiveSubtitle: {
    fontSize: 14,
    color: colors.gold,
    fontWeight: '600',
  },
  inactiveBody: {
    fontSize: 13,
    color: colors.mutedSage,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  inactiveRef: {
    fontSize: 12,
    letterSpacing: 0.8,
    color: colors.mutedSage,
    marginTop: spacing.sm,
  },
  backAction: {
    marginTop: spacing.xs,
  },
});
