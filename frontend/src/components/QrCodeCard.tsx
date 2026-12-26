import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme/colors';
import { fonts, spacing } from '../theme/tokens';

interface QrCodeCardProps {
  value: string;
  eventTitle?: string;
  dateLabel?: string;
  doorsLabel?: string;
  entryLabel?: string;
  referenceLabel?: string;
  size?: number;
  caption?: string;
}

export function QrCodeCard({
  value,
  eventTitle,
  dateLabel,
  doorsLabel,
  entryLabel,
  referenceLabel,
  size = 188,
  caption = 'Admits one guest, once.',
}: QrCodeCardProps) {
  const { pathData, moduleCount } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const parts: string[] = [];

    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.modules.get(row, col)) {
          parts.push(`M${col},${row}h1v1h-1z`);
        }
      }
    }

    return { pathData: parts.join(''), moduleCount: count };
  }, [value]);

  const quietZone = 2;
  const viewBoxSize = moduleCount + quietZone * 2;

  return (
    <View style={styles.wrapper} accessible accessibilityLabel="Ticket invitation QR code">
      {/* Arch-topped cream invitation card matching Luxury invitation.png */}
      <View style={styles.archCard}>
        <View style={styles.innerBorder}>
          {eventTitle ? <Text style={styles.cardTitle}>{eventTitle}</Text> : null}

          <View style={styles.qrWrap}>
            <Svg
              width={size}
              height={size}
              viewBox={`-${quietZone} -${quietZone} ${viewBoxSize} ${viewBoxSize}`}
            >
              <Rect
                x={-quietZone}
                y={-quietZone}
                width={viewBoxSize}
                height={viewBoxSize}
                fill={colors.creamCard}
              />
              <Path d={pathData} fill="#072219" />
            </Svg>
          </View>

          <View style={styles.goldRule} />

          <View style={styles.metaGrid}>
            <View style={styles.metaCol}>
              <Text style={styles.metaLabel}>Date</Text>
              <Text style={styles.metaVal}>{dateLabel ?? '—'}</Text>
            </View>
            <View style={styles.metaCol}>
              <Text style={styles.metaLabel}>Doors</Text>
              <Text style={styles.metaVal}>{doorsLabel ?? '—'}</Text>
            </View>
            <View style={styles.metaCol}>
              <Text style={styles.metaLabel}>Entry</Text>
              <Text style={styles.metaVal}>{entryLabel ?? 'General'}</Text>
            </View>
          </View>

          {referenceLabel ? <Text style={styles.refFooter}>{referenceLabel}</Text> : null}
        </View>
      </View>

      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    width: '100%',
  },
  archCard: {
    width: '100%',
    backgroundColor: colors.creamCard,
    borderTopLeftRadius: 170,
    borderTopRightRadius: 170,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    padding: 8,
  },
  innerBorder: {
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderTopLeftRadius: 162,
    borderTopRightRadius: 162,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    paddingTop: spacing.xxl + 12,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  cardTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 30,
    lineHeight: 36,
    color: '#072219',
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  qrWrap: {
    padding: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldRule: {
    width: '100%',
    height: 1,
    backgroundColor: '#D6C49E',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  metaGrid: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  metaCol: {
    flex: 1,
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: '#6C736B',
    marginBottom: 2,
  },
  metaVal: {
    fontFamily: fonts.serifRegular,
    fontSize: 19,
    color: '#072219',
    textAlign: 'center',
  },
  refFooter: {
    marginTop: spacing.lg,
    fontSize: 13,
    color: '#5B625A',
    letterSpacing: 0.3,
  },
  caption: {
    marginTop: spacing.lg,
    fontSize: 13,
    color: colors.mutedSage,
    textAlign: 'center',
  },
});
