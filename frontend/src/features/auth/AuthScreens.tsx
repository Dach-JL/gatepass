import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/tokens';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthFlowProps {
  initialMode?: AuthMode;
  onSuccess?: () => void;
  onSkipAsGuest?: () => void;
}

export function AuthFlowScreen({
  initialMode = 'login',
  onSuccess,
  onSkipAsGuest,
}: AuthFlowProps) {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerAsOrganizer, setRegisterAsOrganizer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        if (!password) {
          setError('Please enter your password.');
          return;
        }
        await signIn(email.trim(), password);
        onSuccess?.();
      } else if (mode === 'register') {
        if (displayName.trim().length < 2) {
          setError('Display name must be at least 2 characters.');
          return;
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters.');
          return;
        }
        await signUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          phone: phone.trim() || undefined,
          registerAsOrganizer,
        });
        onSuccess?.();
      } else {
        const res = await authApi.forgotPassword(email.trim());
        setInfoMessage(res.message);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to complete request. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.brand}>GATEPASS</Text>
          <Text style={styles.tagline}>
            {mode === 'login'
              ? 'Sign in to book tickets and access your QR pass'
              : mode === 'register'
                ? 'Create your GatePass account'
                : 'Reset your password'}
          </Text>
        </View>

        <View style={styles.card}>
          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          {infoMessage ? (
            <View style={styles.infoBanner}>
              <Text style={styles.infoBannerText}>{infoMessage}</Text>
            </View>
          ) : null}

          {mode === 'register' ? (
            <Input
              label="Full Name"
              placeholder="Abebe Bikila"
              value={displayName}
              onChangeText={setDisplayName}
              autoCapitalize="words"
            />
          ) : null}

          <Input
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          {mode !== 'forgot' ? (
            <Input
              label="Password"
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          ) : null}

          {mode === 'register' ? (
            <>
              <Input
                label="Phone (Optional)"
                placeholder="+251911000000"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <View style={styles.switchRow}>
                <View style={styles.switchTextWrap}>
                  <Text style={styles.switchTitle}>Also enable Organizer tools</Text>
                  <Text style={styles.switchSubtitle}>
                    Publish events, manage tickets, and assign entry staff
                  </Text>
                </View>
                <Switch
                  value={registerAsOrganizer}
                  onValueChange={setRegisterAsOrganizer}
                  trackColor={{ false: colors.border, true: colors.indigo }}
                />
              </View>
            </>
          ) : null}

          <Button
            label={
              mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Send Reset Instructions'
            }
            onPress={() => void handleSubmit()}
            loading={submitting}
            style={styles.submitBtn}
          />

          {mode === 'login' ? (
            <View style={styles.linksRow}>
              <Pressable onPress={() => { setError(null); setInfoMessage(null); setMode('forgot'); }}>
                <Text style={styles.linkText}>Forgot password?</Text>
              </Pressable>
              <Pressable onPress={() => { setError(null); setInfoMessage(null); setMode('register'); }}>
                <Text style={styles.linkText}>Create account</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={styles.backLink}
              onPress={() => {
                setError(null);
                setInfoMessage(null);
                setMode('login');
              }}
            >
              <Text style={styles.linkText}>Back to Sign In</Text>
            </Pressable>
          )}
        </View>

        {onSkipAsGuest ? (
          <Button
            label="Browse Published Events First"
            variant="ghost"
            onPress={onSkipAsGuest}
            style={styles.guestBtn}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  brand: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.navy,
    letterSpacing: 2,
  },
  tagline: {
    marginTop: spacing.xs,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    color: colors.red,
    fontSize: 13,
    fontWeight: '600',
  },
  infoBanner: {
    backgroundColor: '#ECFDF5',
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  infoBannerText: {
    color: colors.teal,
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingVertical: spacing.xs,
  },
  switchTextWrap: {
    flex: 1,
    paddingRight: spacing.md,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.navy,
  },
  switchSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  submitBtn: {
    marginTop: spacing.sm,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  backLink: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  linkText: {
    color: colors.indigo,
    fontSize: 14,
    fontWeight: '600',
  },
  guestBtn: {
    marginTop: spacing.md,
  },
});
