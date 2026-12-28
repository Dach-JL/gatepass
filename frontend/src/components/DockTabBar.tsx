import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Circle, Path, Rect, Svg } from 'react-native-svg';
import { colors } from '../theme/colors';
import { spacing } from '../theme/tokens';

export type DockTabIconKind =
  | 'discover'
  | 'tickets'
  | 'bookings'
  | 'profile'
  | 'orgEvents'
  | 'createEvent'
  | 'assignedEvents';

export interface DockTabItem<T extends string> {
  key: T;
  label: string;
  icon: DockTabIconKind;
}

interface DockTabBarProps<T extends string> {
  items: ReadonlyArray<DockTabItem<T>>;
  activeKey: T;
  onSelect: (key: T) => void;
}

const ICON_SIZE = 17;

function TabVectorIcon({ kind, active }: { kind: DockTabIconKind; active: boolean }) {
  const stroke = active ? colors.goldLight : colors.mutedSage;
  const accent = active ? colors.gold : colors.mutedSage;

  switch (kind) {
    case 'discover':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={9} stroke={stroke} strokeWidth={1.65} />
          <Path
            d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1z"
            stroke={accent}
            strokeWidth={1.65}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'tickets':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.5a1.5 1.5 0 0 0 0 3V15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.5a1.5 1.5 0 0 0 0-3V9z"
            stroke={stroke}
            strokeWidth={1.65}
            strokeLinejoin="round"
          />
          <Path
            d="M10 8v8"
            stroke={accent}
            strokeWidth={1.55}
            strokeDasharray="2 2"
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'bookings':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Rect x={4} y={5} width={16} height={15} rx={2.5} stroke={stroke} strokeWidth={1.65} />
          <Path
            d="M8 3v4M16 3v4M4 10h16"
            stroke={stroke}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
          <Path
            d="M9.5 14.5l2 2 3.5-3.5"
            stroke={accent}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'orgEvents':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Rect x={4} y={4} width={7} height={7} rx={1.5} stroke={stroke} strokeWidth={1.65} />
          <Rect x={13} y={4} width={7} height={7} rx={1.5} stroke={accent} strokeWidth={1.65} />
          <Rect x={4} y={13} width={7} height={7} rx={1.5} stroke={accent} strokeWidth={1.65} />
          <Rect x={13} y={13} width={7} height={7} rx={1.5} stroke={stroke} strokeWidth={1.65} />
        </Svg>
      );
    case 'createEvent':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={9} stroke={stroke} strokeWidth={1.65} />
          <Path
            d="M12 8.5v7M8.5 12h7"
            stroke={accent}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'assignedEvents':
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
            stroke={stroke}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
          <Path
            d="M7 12h10"
            stroke={accent}
            strokeWidth={1.7}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'profile':
    default:
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={8.5} r={3.5} stroke={accent} strokeWidth={1.65} />
          <Path
            d="M5.5 19.5c1.5-3 4-4.5 6.5-4.5s5 1.5 6.5 4.5"
            stroke={stroke}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}

export function DockTabBar<T extends string>({
  items,
  activeKey,
  onSelect,
}: DockTabBarProps<T>) {
  const scalesRef = useRef<Record<string, Animated.Value>>({});

  for (const item of items) {
    if (!scalesRef.current[item.key]) {
      scalesRef.current[item.key] = new Animated.Value(item.key === activeKey ? 1.04 : 1);
    }
  }

  useEffect(() => {
    for (const item of items) {
      const anim = scalesRef.current[item.key];
      const active = item.key === activeKey;
      Animated.spring(anim, {
        toValue: active ? 1.04 : 1,
        mass: 0.4,
        stiffness: 240,
        damping: 18,
        useNativeDriver: true,
      }).start();
    }
  }, [activeKey, items]);

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeWrap}>
      <LinearGradient
        colors={[colors.emeraldMid, colors.obsidianBottom]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.barContainer}
        accessibilityRole="tablist"
      >
        {items.map((item) => {
          const active = item.key === activeKey;
          const scaleAnim = scalesRef.current[item.key];

          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              onPress={() => onSelect(item.key)}
              style={styles.tabSlot}
            >
              <Animated.View
                style={[
                  styles.iconFrame,
                  active && styles.iconFrameActive,
                  { transform: [{ scale: scaleAnim }] },
                ]}
              >
                <TabVectorIcon kind={item.icon} active={active} />
              </Animated.View>

              <Text
                style={[styles.caption, active && styles.captionActive]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              <View style={[styles.activeBar, active && styles.activeBarVisible]} />
            </TouchableOpacity>
          );
        })}
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeWrap: {
    backgroundColor: colors.obsidianBottom,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  barContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: spacing.sm,
    paddingTop: 7,
    paddingBottom: 3,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 1,
  },
  iconFrame: {
    width: 34,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconFrameActive: {
    backgroundColor: 'rgba(223, 193, 120, 0.16)',
    borderColor: colors.gold,
  },
  caption: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: '500',
    color: colors.mutedSage,
    letterSpacing: 0.2,
  },
  captionActive: {
    color: colors.goldLight,
    fontWeight: '600',
  },
  activeBar: {
    marginTop: 2,
    width: 14,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  activeBarVisible: {
    backgroundColor: colors.gold,
  },
});
