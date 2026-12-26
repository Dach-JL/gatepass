import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { fonts, spacing } from '../theme/tokens';
import { LuxuryMedallion } from './ArchMotif';
import { Button } from './Button';

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.centered}>
      <LuxuryMedallion kind="monogram" letter="G" size={88} />
      <ActivityIndicator size="small" color={colors.gold} style={styles.spinner} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.centered}>
      <LuxuryMedallion kind="star" size={76} />
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.message}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.centered}>
      <LuxuryMedallion kind="alert" size={76} />
      <Text style={[styles.title, { color: colors.red }]}>Something went wrong</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <Button label="Try again" variant="secondary" onPress={onRetry} style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  spinner: {
    marginTop: spacing.lg,
  },
  title: {
    marginTop: spacing.lg,
    fontFamily: fonts.serifRegular,
    fontSize: 26,
    color: colors.ivory,
    textAlign: 'center',
  },
  message: {
    marginTop: spacing.sm,
    fontSize: 14,
    color: colors.mutedSage,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  action: {
    marginTop: spacing.xl,
    minWidth: 190,
  },
});
