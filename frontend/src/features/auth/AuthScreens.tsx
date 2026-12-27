import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { LuxuryArchEmblem, LuxuryMedallion } from '../../components/ArchMotif';
import { Button } from '../../components/Button';
import { FallingPassword } from '../../components/FallingPassword';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { fonts, radii, spacing } from '../../theme/tokens';

type AuthMode = 'onboarding' | 'login' | 'register' | 'forgot' | 'verify';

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

  const switchMode = (next: AuthMode) => {
    setError(null);
    setInfoMessage(null);
    setMode(next);
  };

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
      } else if (mode === 'forgot') {
        const res = await authApi.forgotPassword(email.trim());
        setInfoMessage(res.message);
        setMode('verify');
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

  if (mode === 'onboarding') {
    return (
      <ScrollView contentContainerStyle={styles.onboardingContent}>
        <View style={styles.onboardingTop}>
          <Text style={styles.brandWordmark}>GatePass</Text>
          <View style={styles.onboardingArch}>
            <LuxuryArchEmblem variant="waves" height={176} />
          </View>
          <Text style={styles.heroTitle}>Discover, reserve,{'\n'}arrive</Text>
          <Text style={styles.heroSubtitle}>
            Curated evenings, verified invitations, and effortless entry at every door.
          </Text>
        </View>

        <View style={styles.onboardingActions}>
          <Button label="Get started" onPress={() => switchMode('register')} />
          <Button
            label="I have an account"
            variant="secondary"
            onPress={() => switchMode('login')}
          />
          {onSkipAsGuest ? (
            <Button
              label="Browse published events"
              variant="ghost"
              onPress={onSkipAsGuest}
            />
          ) : null}
        </View>
      </ScrollView>
    );
  }

  if (mode === 'verify') {
    return (
      <ScrollView contentContainerStyle={styles.centeredContent}>
        <LuxuryMedallion kind="envelope" size={88} />
        <Text style={styles.heroTitle}>Check your inbox</Text>
        <Text style={styles.heroSubtitle}>
          {infoMessage ??
            `We sent instructions to ${email.trim() || 'your email'}. Follow the link inside to finish updating your access.`}
        </Text>
        <View style={styles.verifyActions}>
          <Button label="Return to sign in" onPress={() => switchMode('login')} />
          <Button
            label="Try another email"
            variant="ghost"
            onPress={() => switchMode('forgot')}
          />
        </View>
      </ScrollView>
    );
  }

  const title =
    mode === 'login'
      ? 'Welcome back'
      : mode === 'register'
        ? 'Join GatePass'
        : 'Reset password';

  const subtitle =
    mode === 'login'
      ? 'Sign in to reserve seats and open your invitation passes.'
      : mode === 'register'
        ? 'Create your guest or organizer identity in moments.'
        : 'Enter your registered email and we will send recovery steps.';

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={() => switchMode('onboarding')}
            hitSlop={10}
            accessibilityRole="button"
          >
            <Text style={styles.brandWordmark}>GatePass</Text>
          </Pressable>
          {onSkipAsGuest ? (
            <Pressable onPress={onSkipAsGuest} hitSlop={10} accessibilityRole="button">
              <Text style={styles.skipLink}>Guest view</Text>
            </Pressable>
          ) : null}
        </View>

        {mode === 'login' ? (
          <View style={styles.fallingLoginWrap}>
            <FallingPassword
              logo={<LuxuryMedallion kind="monogram" letter="G" size={44} />}
              defaultEmail={email}
              errorMessage={error}
              onForgot={() => switchMode('forgot')}
              onLogin={async ({ email: loginEmail, password: loginPassword }) => {
                setError(null);
                if (!loginEmail.trim()) {
                  setError('Please enter your email address.');
                  return false;
                }
                if (!loginPassword) {
                  setError('Please enter your password.');
                  return false;
                }
                try {
                  await signIn(loginEmail.trim(), loginPassword);
                  return true;
                } catch (err) {
                  setError(
                    err instanceof ApiClientError
                      ? err.message
                      : 'Wrong email or password. Try again.',
                  );
                  return false;
                }
              }}
              onSuccess={() => onSuccess?.()}
              options={[
                {
                  label: 'Create account',
                  onPress: () => switchMode('register'),
                },
              ]}
            />
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <Text style={styles.heroTitleLeft}>{title}</Text>
              <Text style={styles.heroSubtitleLeft}>{subtitle}</Text>
            </View>

            <View style={styles.formSection}>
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
                  label="Full name"
                  placeholder="Abebe Bikila"
                  value={displayName}
                  onChangeText={setDisplayName}
                  autoCapitalize="words"
                />
              ) : null}

              <Input
                label="Email address"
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
                    label="Phone (optional)"
                    placeholder="+251911000000"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                  />
                  <View style={styles.switchRow}>
                    <View style={styles.switchTextWrap}>
                      <Text style={styles.switchTitle}>Enable organizer workspace</Text>
                      <Text style={styles.switchSubtitle}>
                        Publish events, ticket categories, and entry staff
                      </Text>
                    </View>
                    <Switch
                      value={registerAsOrganizer}
                      onValueChange={setRegisterAsOrganizer}
                      trackColor={{ false: colors.borderSubtle, true: colors.goldMid }}
                      thumbColor={registerAsOrganizer ? colors.goldLight : colors.ivory}
                    />
                  </View>
                </>
              ) : null}

              <Button
                label={
                  mode === 'register' ? 'Create account' : 'Send reset instructions'
                }
                onPress={() => void handleSubmit()}
                loading={submitting}
                style={styles.submitBtn}
              />

              <Pressable style={styles.backLink} onPress={() => switchMode('login')} hitSlop={8}>
                <Text style={styles.linkText}>Back to sign in</Text>
              </Pressable>
            </View>
          </>
        )}

        {onSkipAsGuest ? (
          <Button
            label="Browse published events first"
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
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  onboardingContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxl,
    justifyContent: 'space-between',
  },
  onboardingTop: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  onboardingArch: {
    marginTop: spacing.md,
  },
  onboardingActions: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  centeredContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
  },
  verifyActions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  brandWordmark: {
    fontFamily: fonts.serifMedium,
    fontSize: 20,
    letterSpacing: 0.6,
    color: colors.gold,
  },
  skipLink: {
    fontSize: 13,
    color: colors.mutedSage,
    fontWeight: '500',
  },
  header: {
    marginBottom: spacing.xl,
  },
  heroTitle: {
    fontFamily: fonts.serifRegular,
    fontSize: 38,
    lineHeight: 42,
    color: colors.ivory,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.mutedSage,
    textAlign: 'center',
    maxWidth: 300,
  },
  heroTitleLeft: {
    fontFamily: fonts.serifRegular,
    fontSize: 36,
    lineHeight: 42,
    color: colors.ivory,
  },
  heroSubtitleLeft: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.mutedSage,
    marginTop: spacing.xs,
  },
  formSection: {
    width: '100%',
  },
  fallingLoginWrap: {
    width: '100%',
    marginTop: spacing.xs,
  },
  errorBanner: {
    backgroundColor: 'rgba(217, 108, 108, 0.14)',
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    color: '#F5B8B8',
    fontSize: 13,
  },
  infoBanner: {
    backgroundColor: 'rgba(223, 193, 120, 0.12)',
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoBannerText: {
    color: colors.goldLight,
    fontSize: 13,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    marginBottom: spacing.md,
  },
  switchTextWrap: {
    flex: 1,
    paddingRight: spacing.md,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ivory,
  },
  switchSubtitle: {
    fontSize: 12,
    color: colors.mutedSage,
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
    fontSize: 14,
    fontWeight: '500',
    color: colors.gold,
  },
  guestBtn: {
    marginTop: spacing.lg,
  },
});
