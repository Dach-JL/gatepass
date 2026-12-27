import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { colors } from '../theme/colors';
import { spacing } from '../theme/tokens';

interface BorderBeamSearchProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onPressFilter?: () => void;
  filterActive?: boolean;
  autoFocus?: boolean;
}

export function BorderBeamSearch({
  value,
  onChangeText,
  placeholder = 'Search events, venues, cities...',
  onPressFilter,
  filterActive = false,
  autoFocus = false,
}: BorderBeamSearchProps) {
  const [focused, setFocused] = useState(false);
  const [width, setWidth] = useState(340);
  const spin = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: focused ? 3200 : 5400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [focused, spin]);

  useEffect(() => {
    Animated.timing(glow, {
      toValue: focused ? 1 : 0.62,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [focused, glow]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  };

  const spinnerSize = Math.max(width * 1.4, 420);

  return (
    <View onLayout={onLayout} style={styles.outerFrame}>
      {/* Static subtle base border */}
      <View style={styles.baseBorder} />

      {/* Rotating champagne-gold border beam */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.beamRotator,
          {
            width: spinnerSize,
            height: spinnerSize,
            opacity: glow,
            transform: [{ rotate }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(223, 193, 120, 0.14)',
            colors.goldMid,
            colors.goldLight,
            'rgba(223, 193, 120, 0.18)',
            'transparent',
          ]}
          locations={[0, 0.34, 0.46, 0.5, 0.58, 0.72]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.beamGradient}
        />
      </Animated.View>

      {/* Inner dark emerald search surface */}
      <View style={[styles.innerBar, focused && styles.innerBarFocused]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35"
            stroke={focused ? colors.goldLight : colors.gold}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>

        <TextInput
          accessibilityLabel="Search events"
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedSage}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.input}
        />

        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => onChangeText('')}
            hitSlop={8}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>×</Text>
          </Pressable>
        ) : null}

        {onPressFilter ? (
          <>
            <View style={styles.vDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open filters"
              onPress={onPressFilter}
              hitSlop={8}
              style={styles.filterBtn}
            >
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M4 6h16M7 12h10M10 18h4"
                  stroke={filterActive ? colors.goldLight : colors.gold}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              </Svg>
              {filterActive ? <View style={styles.filterDot} /> : null}
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerFrame: {
    position: 'relative',
    width: '100%',
    borderRadius: 16,
    padding: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  baseBorder: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.borderSubtle,
  },
  beamRotator: {
    position: 'absolute',
  },
  beamGradient: {
    flex: 1,
  },
  innerBar: {
    width: '100%',
    minHeight: 48,
    borderRadius: 14.5,
    backgroundColor: colors.surfaceInput,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  innerBarFocused: {
    backgroundColor: colors.surfaceElevated,
  },
  input: {
    flex: 1,
    color: colors.ivory,
    fontSize: 14,
    paddingVertical: 10,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(155, 177, 167, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: colors.ivory,
    fontSize: 15,
    lineHeight: 17,
    fontWeight: '600',
  },
  vDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: colors.borderSubtle,
  },
  filterBtn: {
    position: 'relative',
    paddingLeft: 4,
    paddingRight: 2,
    paddingVertical: 4,
  },
  filterDot: {
    position: 'absolute',
    top: 2,
    right: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.goldLight,
  },
});
