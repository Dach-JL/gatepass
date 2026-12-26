import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { colors } from '../theme/colors';
import { fonts } from '../theme/tokens';

export function LuxuryArchEmblem({
  variant = 'waves',
  width = 180,
  height = 170,
}: {
  variant?: 'waves' | 'portal';
  width?: number;
  height?: number;
}) {
  const outerW = 160;
  const outerH = 152;

  return (
    <View style={styles.center}>
      <Svg width={width} height={height} viewBox={`0 0 ${outerW} ${outerH}`}>
        {/* Outer & inner hairline arches */}
        <Path
          d="M 16 146 L 16 74 A 64 64 0 0 1 144 74 L 144 146"
          stroke={colors.goldBorder}
          strokeWidth={1.3}
          fill="none"
        />
        <Path
          d="M 22 146 L 22 75 A 58 58 0 0 1 138 75 L 138 146"
          stroke={colors.goldBorder}
          strokeWidth={1}
          fill="none"
        />
        {/* Star / Moon dot near upper arch */}
        <Circle cx={80} cy={56} r={2.4} fill={colors.ivory} />

        {/* Concentric horizon waves for Discover & Event Detail */}
        {variant === 'waves' ? (
          <>
            <Path
              d="M 30 146 A 50 50 0 0 1 130 146"
              stroke={colors.goldBorder}
              strokeWidth={1}
              fill="none"
            />
            <Path
              d="M 39 146 A 41 41 0 0 1 121 146"
              stroke={colors.goldBorder}
              strokeWidth={1}
              fill="none"
            />
            <Path
              d="M 48 146 A 32 32 0 0 1 112 146"
              stroke={colors.goldBorder}
              strokeWidth={1}
              fill="none"
            />
            <Path
              d="M 57 146 A 23 23 0 0 1 103 146"
              stroke={colors.goldBorder}
              strokeWidth={1}
              fill="none"
            />
          </>
        ) : null}

        {/* Rising solid gold half-sun */}
        <Path d="M 65 146 A 15 15 0 0 1 95 146 Z" fill={colors.gold} />
      </Svg>
    </View>
  );
}

export type MedallionKind =
  | 'monogram'
  | 'star'
  | 'envelope'
  | 'hourglass'
  | 'dots'
  | 'check'
  | 'alert';

export function LuxuryMedallion({
  kind,
  letter = 'G',
  size = 112,
}: {
  kind: MedallionKind;
  letter?: string;
  size?: number;
}) {
  const half = size / 2;

  if (kind === 'check') {
    return (
      <View
        style={[
          styles.medallionWrap,
          {
            width: size,
            height: size,
            borderRadius: half,
            borderWidth: 1.5,
            borderColor: colors.goldBorder,
            padding: 6,
          },
        ]}
      >
        <View
          style={{
            flex: 1,
            width: '100%',
            borderRadius: half,
            backgroundColor: colors.gold,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Svg width={size * 0.48} height={size * 0.48} viewBox="0 0 24 24">
            <Path
              d="M 5 12.5 L 10 17.5 L 19.5 7.5"
              stroke={colors.textOnGold}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.medallionWrap,
        {
          width: size,
          height: size,
          borderRadius: half,
          borderWidth: 1.2,
          borderColor: colors.goldBorder,
          backgroundColor: 'rgba(10, 44, 33, 0.4)',
        },
      ]}
    >
      {kind === 'monogram' ? (
        <Text
          style={{
            fontFamily: fonts.serifRegular,
            fontSize: size * 0.48,
            color: colors.gold,
          }}
        >
          {letter}
        </Text>
      ) : null}

      {kind === 'star' ? (
        <Svg width={size * 0.42} height={size * 0.42} viewBox="0 0 24 24">
          <Path
            d="M 12 2 Q 12 12 22 12 Q 12 12 12 22 Q 12 12 2 12 Q 12 12 12 2 Z"
            fill={colors.gold}
          />
        </Svg>
      ) : null}

      {kind === 'envelope' ? (
        <Svg width={size * 0.46} height={size * 0.46} viewBox="0 0 24 24">
          <Rect
            x={3}
            y={5}
            width={18}
            height={14}
            rx={1.5}
            stroke={colors.gold}
            strokeWidth={1.8}
            fill="none"
          />
          <Path
            d="M 3.5 6 L 12 13 L 20.5 6"
            stroke={colors.gold}
            strokeWidth={1.8}
            fill="none"
          />
        </Svg>
      ) : null}

      {kind === 'hourglass' ? (
        <Svg width={size * 0.44} height={size * 0.44} viewBox="0 0 24 24">
          <Path
            d="M 6 3 H 18 M 6 21 H 18 M 7 3 L 17 21 M 17 3 L 7 21"
            stroke={colors.gold}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      ) : null}

      {kind === 'dots' ? (
        <Svg width={size * 0.46} height={size * 0.24} viewBox="0 0 36 12">
          <Circle cx={6} cy={6} r={2.6} fill={colors.gold} />
          <Circle cx={18} cy={6} r={2.6} fill={colors.gold} />
          <Circle cx={30} cy={6} r={2.6} fill={colors.gold} />
        </Svg>
      ) : null}

      {kind === 'alert' ? (
        <Svg width={size * 0.42} height={size * 0.42} viewBox="0 0 24 24">
          <Line
            x1={12}
            y1={5}
            x2={12}
            y2={14}
            stroke={colors.gold}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <Circle cx={12} cy={18.5} r={1.6} fill={colors.gold} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
