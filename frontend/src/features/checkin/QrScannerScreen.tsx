import { ErrorCode } from '@gatepass/shared';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { staffApi, type StaffAssignedEvent } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/tokens';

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
          headline: 'ENTRY ACCEPTED',
          detail: `${res.ticket.ticketTypeName} · ${res.ticket.publicReference}`,
        });
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'NETWORK_ERROR' || err.statusCode === 0 || err.statusCode >= 500) {
            setOutcome({
              kind: 'NETWORK_ERROR',
              headline: 'NETWORK / SERVER ERROR',
              detail: 'Could not verify ticket online. Do NOT admit without organizer escalation.',
            });
          } else if (err.code === ErrorCode.TICKET_ALREADY_USED) {
            setOutcome({
              kind: 'ALREADY_USED',
              headline: 'ALREADY USED',
              detail: err.message,
            });
          } else if (err.code === ErrorCode.WRONG_EVENT) {
            setOutcome({
              kind: 'WRONG_EVENT',
              headline: 'WRONG EVENT',
              detail: 'This ticket belongs to a different event.',
            });
          } else if (err.code === ErrorCode.EVENT_NOT_ON_SALE) {
            setOutcome({
              kind: 'CANCELLED',
              headline: 'EVENT INACTIVE / CANCELLED',
              detail: err.message,
            });
          } else {
            setOutcome({
              kind: 'INVALID',
              headline: 'INVALID TICKET',
              detail: err.message,
            });
          }
        } else {
          setOutcome({
            kind: 'NETWORK_ERROR',
            headline: 'VERIFICATION FAILED',
            detail: 'Unexpected error while contacting server. Do NOT admit.',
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

  const bannerColor = (kind: ScanOutcomeKind): string => {
    switch (kind) {
      case 'ACCEPTED':
        return colors.teal;
      case 'ALREADY_USED':
        return colors.amber;
      case 'NETWORK_ERROR':
        return colors.navy;
      default:
        return colors.red;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={styles.eventTitle} numberOfLines={1}>
            {event.title}
          </Text>
          <Text style={styles.topSub}>Online Server-Verified Scanner</Text>
        </View>
        <Pressable onPress={() => setManualMode((v) => !v)} style={styles.modeBtn}>
          <Text style={styles.modeText}>{manualMode ? 'Camera' : 'Manual'}</Text>
        </Pressable>
      </View>

      {manualMode ? (
        <View style={styles.manualContainer}>
          <View style={styles.manualCard}>
            <Text style={styles.manualTitle}>Manual QR Credential Entry</Text>
            <Input
              label="Opaque Ticket Credential"
              placeholder="Paste or type scanned credential"
              value={manualCredential}
              onChangeText={setManualCredential}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button
              label="Validate Ticket"
              onPress={() => void submitCredential(manualCredential)}
              loading={validating}
            />
          </View>
        </View>
      ) : !permission ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.surface} />
        </View>
      ) : !permission.granted ? (
        <View style={styles.centered}>
          <Text style={styles.permTitle}>Camera Permission Required</Text>
          <Text style={styles.permSub}>
            GatePass needs camera access only while scanning event tickets.
          </Text>
          <Button
            label="Grant Camera Permission"
            onPress={() => void requestPermission()}
            style={styles.permBtn}
          />
        </View>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleBarcodeScanned}
          />
          <View style={styles.overlayFrame}>
            <View style={styles.reticle} />
            <Text style={styles.hintText}>
              {validating ? 'Verifying with server...' : 'Align attendee QR code inside the frame'}
            </Text>
          </View>
        </View>
      )}

      {outcome ? (
        <View
          accessibilityLiveRegion="assertive"
          style={[styles.resultSheet, { backgroundColor: bannerColor(outcome.kind) }]}
        >
          <Text style={styles.resultHeadline}>{outcome.headline}</Text>
          <Text style={styles.resultDetail}>{outcome.detail}</Text>
          <Button
            label="Scan Next Ticket"
            variant="secondary"
            onPress={resetForNextScan}
            style={styles.nextBtn}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.navy,
  },
  backBtn: { paddingVertical: 4 },
  backText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  topCenter: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
  eventTitle: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  topSub: { color: '#CBD5E1', fontSize: 11, marginTop: 2 },
  modeBtn: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: '#1E293B',
  },
  modeText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  cameraWrap: { flex: 1, position: 'relative' },
  overlayFrame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    borderRadius: radii.lg,
    backgroundColor: 'transparent',
  },
  hintText: {
    marginTop: spacing.lg,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: 'rgba(16,24,40,0.75)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.full,
  },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  permTitle: { color: colors.surface, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  permSub: { color: '#CBD5E1', fontSize: 14, textAlign: 'center', marginTop: spacing.sm },
  permBtn: { marginTop: spacing.lg, minWidth: 220 },
  manualContainer: { flex: 1, padding: spacing.lg, justifyContent: 'center' },
  manualCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
  },
  manualTitle: { fontSize: 17, fontWeight: '800', color: colors.navy, marginBottom: spacing.md },
  resultSheet: {
    padding: spacing.xl,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
  },
  resultHeadline: {
    color: colors.surface,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1,
  },
  resultDetail: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  nextBtn: { marginTop: spacing.lg },
});
