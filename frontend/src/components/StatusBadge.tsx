import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/tokens';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const toneMap: Record<BadgeTone, string> = {
  success: colors.gold,
  warning: colors.amber,
  danger: colors.red,
  info: colors.goldLight,
  neutral: colors.mutedSage,
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const fg = toneMap[tone];
  return (
    <View style={styles.badge}>
      <Text style={[styles.text, { color: fg }]}>{formatStatusLabel(label)}</Text>
    </View>
  );
}

function formatStatusLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function getStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'PUBLISHED':
    case 'CONFIRMED':
    case 'ISSUED':
    case 'ACCEPTED':
    case 'SUCCEEDED':
      return 'success';
    case 'PENDING_PAYMENT':
    case 'PENDING':
    case 'REFUND_PENDING':
    case 'DRAFT':
      return 'warning';
    case 'CANCELLED':
    case 'EXPIRED':
    case 'PAYMENT_FAILED':
    case 'FAILED':
    case 'VOIDED':
      return 'danger';
    case 'CHECKED_IN':
    case 'COMPLETED':
      return 'info';
    default:
      return 'neutral';
  }
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs / 2,
  },
  text: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
});
