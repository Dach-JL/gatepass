import { Role } from '@gatepass/shared';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL, ApiClientError } from '../../api/client';
import { usersApi } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { EmptyState } from '../../components/StateView';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth, type WorkspaceMode } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/tokens';

interface ProfileScreenProps {
  onOpenNotifications: () => void;
  onRequireAuth: () => void;
}

export function ProfileScreen({
  onOpenNotifications,
  onRequireAuth,
}: ProfileScreenProps) {
  const { user, accessToken, activeWorkspace, switchWorkspace, refreshProfile, signOut } =
    useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to manage your profile"
        subtitle="Switch between Attendee, Organizer, and Staff workspaces with one account."
        actionLabel="Sign In / Register"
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
    { key: 'STAFF', label: 'Entry Staff', enabled: canUseStaff },
  ];

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await usersApi.updateMe(accessToken, {
        displayName: displayName.trim(),
        phone: phone.trim(),
      });
      await refreshProfile();
      setFeedback('Profile updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.name}>{user.displayName}</Text>
        <Text style={styles.email}>{user.email}</Text>
        <View style={styles.rolesRow}>
          {user.roles.map((r) => (
            <StatusBadge key={r} label={r} tone="info" />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Workspace Switcher</Text>
        <Text style={styles.sectionSub}>
          Switch roles without creating separate accounts.
        </Text>
        <View style={styles.workspaceRow}>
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
                  style={[styles.wsBtn, active && styles.wsBtnActive]}
                >
                  <Text style={[styles.wsBtnText, active && styles.wsBtnTextActive]}>
                    {w.label}
                  </Text>
                </Pressable>
              );
            })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Profile Details</Text>
        {feedback ? <Text style={styles.successText}>{feedback}</Text> : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Input label="Display Name" value={displayName} onChangeText={setDisplayName} />
        <Input
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          placeholder="+251911000000"
          keyboardType="phone-pad"
        />
        <Button label="Save Changes" onPress={() => void handleSave()} loading={saving} />
      </View>

      <View style={styles.card}>
        <Button
          label="Notifications Inbox"
          variant="secondary"
          onPress={onOpenNotifications}
        />
        <View style={styles.metaBox}>
          <Text style={styles.metaLabel}>Connected API</Text>
          <Text style={styles.metaValue}>{API_BASE_URL}</Text>
        </View>
        <Button
          label="Sign Out"
          variant="danger"
          onPress={() => void signOut()}
          style={styles.mtMd}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { fontSize: 20, fontWeight: '800', color: colors.navy },
  email: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  rolesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.navy, marginBottom: 4 },
  sectionSub: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.md },
  workspaceRow: { flexDirection: 'row', gap: spacing.sm },
  wsBtn: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  wsBtnActive: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  wsBtnText: { fontSize: 13, fontWeight: '700', color: colors.navy },
  wsBtnTextActive: { color: colors.surface },
  successText: { color: colors.teal, fontSize: 13, fontWeight: '600', marginBottom: spacing.sm },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600', marginBottom: spacing.sm },
  metaBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
  },
  metaLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  metaValue: { fontSize: 12, color: colors.navy, marginTop: 2 },
  mtMd: { marginTop: spacing.md },
});
