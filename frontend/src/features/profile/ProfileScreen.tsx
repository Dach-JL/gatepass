import { Role } from '@gatepass/shared';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL, ApiClientError } from '../../api/client';
import { authApi, usersApi } from '../../api/endpoints';
import { LuxuryMedallion } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { EmptyState } from '../../components/StateView';
import { useAuth, type WorkspaceMode } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { fonts, radii, spacing } from '../../theme/tokens';

interface ProfileScreenProps {
  onOpenNotifications: () => void;
  onRequireAuth: () => void;
}

type ProfileView = 'main' | 'settings' | 'help';

const HELP_ITEMS = [
  {
    q: 'QR pass will not scan?',
    a: 'Increase screen brightness and hold your invitation steady inside the door scanner arch. Entry staff can also look up your ticket reference manually.',
  },
  {
    q: 'Invitation missing after payment?',
    a: 'Paid reservations issue QR invitations as soon as the organizer confirms your uploaded bank or Telebirr receipt screenshot. Check Booking history for live status.',
  },
  {
    q: 'Payment pending verification?',
    a: 'Open your reservation in Bookings, confirm your transaction reference and receipt screenshot are attached, and tap Check status.',
  },
  {
    q: 'Event missing or cancelled?',
    a: 'Draft or unpublished events only appear to the organizer. If an event was cancelled by its host, your booking status updates automatically.',
  },
];

export function ProfileScreen({
  onOpenNotifications,
  onRequireAuth,
}: ProfileScreenProps) {
  const {
    user,
    accessToken,
    activeWorkspace,
    switchWorkspace,
    refreshProfile,
    patchUserOptimistic,
    signOut,
  } = useAuth();
  const [view, setView] = useState<ProfileView>('main');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedHelp, setExpandedHelp] = useState<number | null>(0);

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to GatePass"
        subtitle="Switch seamlessly between Attendee, Organizer, and Entry Staff workspaces."
        actionLabel="Sign in or register"
        onAction={onRequireAuth}
      />
    );
  }

  const canUseOrganizer =
    user.roles.includes(Role.ORGANIZER) || user.roles.includes(Role.ADMIN);
  const canUseStaff = user.roles.includes(Role.STAFF) || user.roles.includes(Role.ADMIN);

  const availableWorkspaces: Array<{ key: WorkspaceMode; label: string; enabled: boolean }> = [
    { key: 'ATTENDEE', label: 'Attendee', enabled: true },
    { key: 'ORGANIZER', label: 'Organizer', enabled: canUseOrganizer },
    { key: 'STAFF', label: 'Entry staff', enabled: canUseStaff },
  ];

  const initials = (user.displayName || user.email || 'G').trim().charAt(0).toUpperCase();

  const handleSave = async () => {
    const prevName = user.displayName;
    const prevPhone = user.phone;
    const nextName = displayName.trim();
    const nextPhone = phone.trim();

    // Update UI immediately first, then sync with server
    patchUserOptimistic({ displayName: nextName, phone: nextPhone || null });
    setFeedback('Personal details saved.');
    setSaving(true);
    setError(null);
    try {
      await usersApi.updateMe(accessToken, {
        displayName: nextName,
        phone: nextPhone,
      });
      await refreshProfile();
    } catch (err) {
      patchUserOptimistic({ displayName: prevName, phone: prevPhone });
      setFeedback(null);
      setError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    setError(null);
    setResetSent(null);
    try {
      const res = await authApi.forgotPassword(user.email);
      setResetSent(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not send reset email.');
    }
  };

  if (view === 'help') {
    return (
      <View style={styles.container}>
        <View style={styles.navBar}>
          <Pressable onPress={() => setView('settings')} style={styles.backBtn} hitSlop={10}>
            <Text style={styles.backArrow}>←</Text>
          </Pressable>
          <Text style={styles.navTitle}>Help</Text>
          <View style={styles.navSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.subIntro}>
            Answers for guests, hosts, and entrance teams.
          </Text>

          {HELP_ITEMS.map((item, idx) => {
            const open = expandedHelp === idx;
            return (
              <Pressable
                key={item.q}
                onPress={() => setExpandedHelp(open ? null : idx)}
                style={styles.faqRow}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.faqQuestion}>{item.q}</Text>
                  <Text style={styles.goldAction}>{open ? '−' : '+'}</Text>
                </View>
                {open ? <Text style={styles.faqAnswer}>{item.a}</Text> : null}
              </Pressable>
            );
          })}

          <View style={styles.supportBox}>
            <Text style={styles.supportTitle}>Direct assistance</Text>
            <Text style={styles.supportCopy}>
              Include your booking reference or ticket public ID when reaching out to your event organizer.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (view === 'settings') {
    return (
      <View style={styles.container}>
        <View style={styles.navBar}>
          <Pressable onPress={() => setView('main')} style={styles.backBtn} hitSlop={10}>
            <Text style={styles.backArrow}>←</Text>
          </Pressable>
          <Text style={styles.navTitle}>Settings</Text>
          <View style={styles.navSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionEyebrow}>Personal details</Text>
          {feedback ? (
            <View style={styles.infoBanner}>
              <Text style={styles.infoBannerText}>{feedback}</Text>
            </View>
          ) : null}
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}
          {resetSent ? (
            <View style={styles.infoBanner}>
              <Text style={styles.infoBannerText}>{resetSent}</Text>
            </View>
          ) : null}

          <Input label="Display name" value={displayName} onChangeText={setDisplayName} />
          <Input
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="+251911000000"
            keyboardType="phone-pad"
          />
          <Button label="Save changes" onPress={() => void handleSave()} loading={saving} />

          <View style={styles.sectionDivider} />

          <Pressable onPress={() => void handleSendPasswordReset()} style={styles.menuRow}>
            <View>
              <Text style={styles.menuTitle}>Password reset</Text>
              <Text style={styles.menuSub}>Send reset link to {user.email}</Text>
            </View>
            <Text style={styles.goldAction}>Send</Text>
          </Pressable>

          <Pressable onPress={() => setView('help')} style={styles.menuRow}>
            <View>
              <Text style={styles.menuTitle}>Help & FAQ</Text>
              <Text style={styles.menuSub}>QR entry, payment screenshots, and tickets</Text>
            </View>
            <Text style={styles.goldAction}>›</Text>
          </Pressable>

          <View style={styles.metaBox}>
            <Text style={styles.metaLabel}>Connected GatePass API</Text>
            <Text style={styles.metaValue}>{API_BASE_URL}</Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.identityHeader}>
        <LuxuryMedallion kind="monogram" letter={initials} size={82} />
        <Text style={styles.name}>{user.displayName}</Text>
        <Text style={styles.email}>{user.email}</Text>
      </View>

      <Text style={styles.sectionEyebrow}>Workspace</Text>
      {availableWorkspaces
        .filter((w) => w.enabled)
        .map((w) => {
          const active = activeWorkspace === w.key;
          return (
            <Pressable
              key={w.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => switchWorkspace(w.key)}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
            >
              <Text style={styles.menuTitle}>{w.label}</Text>
              <Text style={active ? styles.goldActiveCheck : styles.goldAction}>
                {active ? '✓ Active' : 'Switch'}
              </Text>
            </Pressable>
          );
        })}

      <Text style={[styles.sectionEyebrow, styles.mtLg]}>Account</Text>

      <Pressable
        onPress={onOpenNotifications}
        style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
      >
        <Text style={styles.menuTitle}>Notifications</Text>
        <Text style={styles.goldAction}>›</Text>
      </Pressable>

      <Pressable
        onPress={() => {
          setFeedback(null);
          setError(null);
          setDisplayName(user.displayName);
          setPhone(user.phone ?? '');
          setView('settings');
        }}
        style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
      >
        <Text style={styles.menuTitle}>Settings</Text>
        <Text style={styles.goldAction}>›</Text>
      </Pressable>

      <Pressable
        onPress={() => setView('help')}
        style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
      >
        <Text style={styles.menuTitle}>Help</Text>
        <Text style={styles.goldAction}>›</Text>
      </Pressable>

      <Button
        label="Sign out"
        variant="danger"
        onPress={() => void signOut()}
        style={styles.signOutBtn}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backArrow: { fontSize: 22, color: colors.gold },
  navTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 24,
    color: colors.ivory,
  },
  navSpacer: { width: 32 },
  identityHeader: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: 6,
  },
  name: {
    fontFamily: fonts.serifRegular,
    fontSize: 30,
    color: colors.ivory,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  email: {
    fontSize: 13,
    color: colors.mutedSage,
    textAlign: 'center',
  },
  sectionEyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.gold,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  mtLg: { marginTop: spacing.xl },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  pressed: { opacity: 0.72 },
  menuTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 21,
    color: colors.ivory,
  },
  menuSub: {
    fontSize: 12,
    color: colors.mutedSage,
    marginTop: 2,
  },
  goldAction: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.gold,
  },
  goldActiveCheck: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.goldLight,
  },
  sectionDivider: {
    height: spacing.lg,
  },
  infoBanner: {
    backgroundColor: 'rgba(223, 193, 120, 0.12)',
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoBannerText: { color: colors.goldLight, fontSize: 13 },
  errorBanner: {
    backgroundColor: 'rgba(217, 108, 108, 0.14)',
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBannerText: { color: '#F5B8B8', fontSize: 13 },
  metaBox: {
    marginTop: spacing.xl,
    padding: spacing.md,
    backgroundColor: colors.surfaceInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  metaLabel: { fontSize: 11, color: colors.gold, fontWeight: '600' },
  metaValue: { fontSize: 12, color: colors.mutedSage, marginTop: 4 },
  signOutBtn: { marginTop: spacing.xl },
  subIntro: {
    fontSize: 14,
    color: colors.mutedSage,
    marginBottom: spacing.md,
  },
  faqRow: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  faqQuestion: {
    flex: 1,
    fontFamily: fonts.serifRegular,
    fontSize: 20,
    color: colors.ivory,
  },
  faqAnswer: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.mutedSage,
    marginTop: spacing.sm,
  },
  supportBox: {
    marginTop: spacing.xl,
    padding: spacing.lg,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surfaceInput,
  },
  supportTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 20,
    color: colors.gold,
    marginBottom: 4,
  },
  supportCopy: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedSage,
  },
});
