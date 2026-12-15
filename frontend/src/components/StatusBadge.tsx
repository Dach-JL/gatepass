import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { radii, spacing } from '../theme/tokens';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const toneMap: Record<BadgeTone, { bg: string; fg: string }> = {
  success: { bg: '#ECFDF5', fg: colors.teal },
  warning: { bg: '#FFFBEB', fg: colors.amber },
  danger: { bg: '#FEF2F2', fg: colors.red },
  info: { bg: '#EEF2FF', fg: colors.indigo },
  neutral: { bg: '#F1F5F9', fg: colors.textMuted },
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const palette = toneMap[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{label}</Text>
    </View>
  );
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
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
