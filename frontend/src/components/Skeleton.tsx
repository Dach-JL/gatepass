import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors } from '../theme/colors';
import { radii, spacing } from '../theme/tokens';

function useSkeletonPulse(): Animated.Value {
  const opacity = useRef(new Animated.Value(0.42)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.42,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return opacity;
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = radii.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const opacity = useSkeletonPulse();
  return (
    <Animated.View
      style={[
        styles.block,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function SyncingPill() {
  const opacity = useSkeletonPulse();
  return (
    <View style={styles.syncWrap}>
      <Animated.View style={[styles.syncDot, { opacity }]} />
    </View>
  );
}

export function DiscoverSkeleton() {
  return (
    <View style={styles.discoverWrap}>
      <View style={styles.archSkeletonWrap}>
        <SkeletonBlock width={148} height={172} borderRadius={74} />
      </View>
      <View style={styles.featuredSkeletonFooter}>
        <View style={styles.flexOne}>
          <SkeletonBlock width={72} height={10} />
          <SkeletonBlock width="78%" height={24} style={styles.mtSm} />
          <SkeletonBlock width="58%" height={12} style={styles.mtXs} />
        </View>
        <SkeletonBlock width={44} height={14} />
      </View>

      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.rowSkeleton}>
          <View style={styles.flexOne}>
            <SkeletonBlock width="68%" height={20} />
            <SkeletonBlock width="48%" height={12} style={styles.mtXs} />
          </View>
          <SkeletonBlock width={64} height={12} />
        </View>
      ))}
    </View>
  );
}

export function EventDetailSkeleton() {
  return (
    <View style={styles.paddedWrap}>
      <View style={styles.navPlaceholder}>
        <SkeletonBlock width={28} height={18} />
        <SkeletonBlock width={86} height={12} />
        <View style={styles.spacer32} />
      </View>
      <View style={styles.archSkeletonWrap}>
        <SkeletonBlock width={132} height={154} borderRadius={66} />
      </View>
      <SkeletonBlock width="84%" height={30} style={styles.mtMd} />
      <SkeletonBlock width="64%" height={14} style={styles.mtSm} />
      <SkeletonBlock width="72%" height={14} style={styles.mtXs} />
      <SkeletonBlock width="100%" height={54} style={styles.mtLg} />
      <SkeletonBlock width={140} height={20} style={styles.mtLg} />
      {[0, 1].map((i) => (
        <View key={i} style={styles.cardSkeleton}>
          <View style={styles.flexOne}>
            <SkeletonBlock width="55%" height={18} />
            <SkeletonBlock width="42%" height={12} style={styles.mtXs} />
          </View>
          <SkeletonBlock width={92} height={32} borderRadius={radii.full} />
        </View>
      ))}
    </View>
  );
}

export function ListRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View style={styles.listWrap}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={styles.rowSkeleton}>
          <View style={styles.flexOne}>
            <SkeletonBlock width="70%" height={20} />
            <SkeletonBlock width="52%" height={12} style={styles.mtXs} />
            <SkeletonBlock width="34%" height={12} style={styles.mtXs} />
          </View>
          <SkeletonBlock width={68} height={14} />
        </View>
      ))}
    </View>
  );
}

export function OrganizerDashboardSkeleton() {
  return (
    <View style={styles.listWrap}>
      <View style={styles.gridRow}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.gridCardSkeleton}>
            <SkeletonBlock width={48} height={26} />
            <SkeletonBlock width={72} height={12} style={styles.mtXs} />
          </View>
        ))}
      </View>
      <ListRowsSkeleton rows={3} />
    </View>
  );
}

export function DetailCardSkeleton() {
  return (
    <View style={styles.detailWrap}>
      <View style={styles.navPlaceholder}>
        <SkeletonBlock width={28} height={18} />
        <SkeletonBlock width={110} height={14} />
        <View style={styles.spacer32} />
      </View>
      <View style={styles.centerBlock}>
        <SkeletonBlock width={84} height={84} borderRadius={42} />
        <SkeletonBlock width={180} height={28} style={styles.mtMd} />
        <SkeletonBlock width={220} height={14} style={styles.mtXs} />
      </View>
      <View style={styles.tallCardSkeleton}>
        <SkeletonBlock width="100%" height={16} />
        <SkeletonBlock width="86%" height={16} style={styles.mtSm} />
        <SkeletonBlock width="62%" height={16} style={styles.mtSm} />
      </View>
      <SkeletonBlock width="100%" height={48} borderRadius={radii.sm} style={styles.mtMd} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    backgroundColor: '#124232',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  syncWrap: {
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.gold,
  },
  flexOne: { flex: 1 },
  spacer32: { width: 32 },
  mtXs: { marginTop: spacing.xs },
  mtSm: { marginTop: spacing.sm },
  mtMd: { marginTop: spacing.md },
  mtLg: { marginTop: spacing.lg },
  discoverWrap: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  archSkeletonWrap: {
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  featuredSkeletonFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  paddedWrap: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  detailWrap: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  navPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  centerBlock: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  listWrap: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  rowSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  cardSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  tallCardSkeleton: {
    padding: spacing.lg,
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    marginTop: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  gridCardSkeleton: {
    width: '48%',
    padding: spacing.md,
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
});
