import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme/colors';
import { radii, spacing } from '../theme/tokens';

interface QrCodeCardProps {
  value: string;
  size?: number;
  caption?: string;
}

export function QrCodeCard({
  value,
  size = 216,
  caption = 'Present this QR code at the entrance. Verified online.',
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
    <View style={styles.wrapper} accessible accessibilityLabel="Ticket QR code">
      <View style={styles.qrFrame}>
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
            fill="#FFFFFF"
          />
          <Path d={pathData} fill="#101828" />
        </Svg>
      </View>
      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  caption: {
    marginTop: spacing.md,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
