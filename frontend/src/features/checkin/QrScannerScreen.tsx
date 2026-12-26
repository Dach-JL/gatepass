import { ErrorCode } from '@gatepass/shared';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { ApiClientError } from '../../api/client';
import { staffApi, type StaffAssignedEvent } from '../../api/endpoints';
import { LuxuryMedallion } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { fonts, radii, spacing } from '../../theme/tokens';

type ScanOutcomeKind =
  | 'ACCEPTED'
  | 'ALREADY_USED'
  | 'WRONG_EVENT'
  | 'CANCELLED'
  | 'INVALID'
  | 'NETWORK_ERROR';

interface ScanOutcome {
  kind: ScanOutcomeKind;
  headline: string;
  detail: string;
  ticketTypeName?: string;
  publicReference?: string;
}

interface QrScannerScreenProps {
  event: StaffAssignedEvent;
  onBack: () => void;
}

export function QrScannerScreen({ event, onBack }: QrScannerScreenProps) {
  const { accessToken } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [validating, setValidating] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCredential, setManualCredential] = useState('');

  const submitCredential = useCallback(
    async (rawCredential: string) => {
      if (!accessToken || validating) return;
      const trimmed = rawCredential.trim();
      if (!trimmed) return;

      setValidating(true);
      setOutcome(null);

      try {
        const res = await staffApi.validateCheckIn(accessToken, event.id, trimmed, 'expo-mobile');
        setOutcome({
          kind: 'ACCEPTED',
          headline: 'Welcome',
          detail: 'Valid invitation. Admit one guest.',
          ticketTypeName: res.ticket.ticketTypeName,
          publicReference: res.ticket.publicReference,
        });
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'NETWORK_ERROR' || err.statusCode === 0 || err.statusCode >= 500) {
            setOutcome({
              kind: 'NETWORK_ERROR',
              headline: 'Connection issue',
              detail: 'Could not verify invitation online. Do not admit without escalation.',
            });
          } else if (err.code === ErrorCode.TICKET_ALREADY_USED) {
            setOutcome({
              kind: 'ALREADY_USED',
              headline: 'Already used',
              detail: err.message,
            });
          } else if (err.code === ErrorCode.WRONG_EVENT) {
            setOutcome({
              kind: 'WRONG_EVENT',
              headline: 'Wrong event',
              detail: 'This invitation belongs to a different event.',
            });
          } else if (err.code === ErrorCode.EVENT_NOT_ON_SALE) {
            setOutcome({
              kind: 'CANCELLED',
              headline: 'Event inactive',
              detail: err.message,
            });
          } else {
            setOutcome({
              kind: 'INVALID',
              headline: 'Invalid pass',
              detail: err.message,
            });
          }
        } else {
          setOutcome({
            kind: 'NETWORK_ERROR',
            headline: 'Verification failed',
            detail: 'Unexpected error while checking invitation. Do not admit.',
          });
        }
      } finally {
        setValidating(false);
      }
    },
    [accessToken, event.id, validating],
  );

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (validating || outcome !== null) return;
    void submitCredential(result.data);
  };

  const resetForNextScan = () => {
    setOutcome(null);
    setManualCredential('');
  };

  if (outcome) {
    const accepted = outcome.kind === 'ACCEPTED';
    return (
      <View style={styles.outcomeScreen} accessibilityLiveRegion="assertive">
        <View style={styles.topBar}>
          <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
            <Text style={styles.backArrow}>←</Text>
          </Pressable>
          <Text style={styles.topEyebrow} numberOfLines={1}>
            {event.title}
          </Text>
          <View style={styles.topSpacer} />
        </View>

        <View style={styles.outcomeCenter}>
          <LuxuryMedallion kind={accepted ? 'check' : 'alert'} size={96} />
          <Text style={styles.outcomeHeadline}>{outcome.headline}</Text>
          <Text style={styles.outcomeDetail}>{outcome.detail}</Text>

          {accepted && outcome.ticketTypeName ? (
            <View style={styles.outcomeMetaBox}>
              <View style={styles.outcomeMetaRow}>
                <Text style={styles.outcomeMetaLabel}>Category</Text>
                <Text style={styles.outcomeMetaVal}>{outcome.ticketTypeName}</Text>
              </View>
              {outcome.publicReference ? (
                <View style={styles.outcomeMetaRow}>
                  <Text style={styles.outcomeMetaLabel}>Reference</Text>
                  <Text style={styles.outcomeMetaVal}>{outcome.publicReference}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={styles.escalationNote}>
              {outcome.kind === 'ALREADY_USED'
                ? 'Escalate to the event organizer before allowing entry.'
                : 'Verify guest identity or direct them to event support.'}
            </Text>
          )}
        </View>

        <View style={styles.outcomeFooter}>
          <Button
            label="Scan next guest"
            variant={accepted ? 'primary' : 'secondary'}
            onPress={resetForNextScan}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={styles.eventTitle} numberOfLines={1}>
            {event.title}
          </Text>
          <Text style={styles.topSub}>Door verification</Text>
        </View>
        <Pressable onPress={() => setManualMode((v) => !v)} style={styles.modeBtn}>
          <Text style={styles.modeText}>{manualMode ? 'Camera' : 'Manual'}</Text>
        </Pressable>
      </View>

      {manualMode ? (
        <View style={styles.manualContainer}>
          <View style={styles.manualCard}>
            <Text style={styles.manualTitle}>Manual credential check</Text>
            <Input
              label="Opaque invitation credential"
              placeholder="Paste or enter scanned credential"
              value={manualCredential}
              onChangeText={setManualCredential}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button
              label="Validate invitation"
              onPress={() => void submitCredential(manualCredential)}
              loading={validating}
            />
          </View>
        </View>
      ) : !permission ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.gold} />
        </View>
      ) : !permission.granted ? (
        <View style={styles.centered}>
          <Text style={styles.permTitle}>Camera permission required</Text>
          <Text style={styles.permSub}>
            GatePass uses your camera only while scanning invitations at the entrance.
          </Text>
          <Button
            label="Grant camera permission"
            onPress={() => void requestPermission()}
            style={styles.permBtn}
          />
        </View>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            style={styles.cameraFill}
            facing="back"
            enableTorch={torchOn}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleBarcodeScanned}
          />
          <View style={styles.overlayFrame} pointerEvents="box-none">
            <Svg width={240} height={280} viewBox="0 0 240 280">
              <Path
                d="M20 268 V120 C20 60 64 16 120 16 C176 16 220 60 220 120 V268 Z"
                fill="none"
                stroke={colors.gold}
                strokeWidth={2.5}
              />
            </Svg>
            <Text style={styles.hintText}>
              {validating ? 'Verifying invitation...' : 'Hold the QR code inside the arch'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTorchOn((v) => !v)}
              style={styles.torchBtn}
            >
              <Text style={styles.torchText}>
                {torchOn ? 'Turn off light' : 'Turn on light'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.obsidianBottom },
  outcomeScreen: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backArrow: { color: colors.gold, fontSize: 22 },
  topEyebrow: {
    flex: 1,
    fontSize: 13,
    color: colors.gold,
    textAlign: 'center',
    fontWeight: '500',
  },
  topSpacer: { width: 32 },
  topCenter: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
  eventTitle: {
    fontFamily: fonts.serifRegular,
    color: colors.ivory,
    fontSize: 20,
  },
  topSub: { color: colors.gold, fontSize: 11, marginTop: 2, letterSpacing: 0.4 },
  modeBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surfaceInput,
  },
  modeText: { color: colors.goldLight, fontSize: 12, fontWeight: '600' },
  cameraWrap: { flex: 1, position: 'relative' },
  cameraFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  overlayFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(2, 16, 11, 0.35)',
  },
  hintText: {
    marginTop: spacing.lg,
    color: colors.ivory,
    fontSize: 14,
    fontWeight: '500',
    backgroundColor: 'rgba(2, 16, 11, 0.78)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  torchBtn: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: 'rgba(6, 36, 27, 0.85)',
  },
  torchText: {
    color: colors.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  permTitle: {
    fontFamily: fonts.serifRegular,
    color: colors.ivory,
    fontSize: 26,
    textAlign: 'center',
  },
  permSub: {
    color: colors.mutedSage,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 20,
  },
  permBtn: { marginTop: spacing.lg, minWidth: 220 },
  manualContainer: { flex: 1, padding: spacing.xl, justifyContent: 'center' },
  manualCard: {
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.xl,
  },
  manualTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 24,
    color: colors.ivory,
    marginBottom: spacing.md,
  },
  outcomeCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  outcomeHeadline: {
    fontFamily: fonts.serifRegular,
    fontSize: 38,
    color: colors.ivory,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  outcomeDetail: {
    fontSize: 15,
    color: colors.mutedSage,
    textAlign: 'center',
    lineHeight: 22,
  },
  outcomeMetaBox: {
    width: '100%',
    marginTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  outcomeMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  outcomeMetaLabel: { fontSize: 13, color: colors.mutedSage },
  outcomeMetaVal: { fontSize: 14, fontWeight: '600', color: colors.goldLight },
  escalationNote: {
    marginTop: spacing.md,
    fontSize: 13,
    color: colors.gold,
    textAlign: 'center',
  },
  outcomeFooter: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
});
