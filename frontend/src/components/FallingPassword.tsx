import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Circle, Path, Svg } from 'react-native-svg';
import { colors } from '../theme/colors';
import { fonts, radii, spacing } from '../theme/tokens';

type Phase = 'idle' | 'checking' | 'wrong' | 'right';

export interface FallingPasswordOption {
  label: string;
  onPress: () => void;
}

export interface FallingPasswordCopy {
  title: string;
  description: string;
  email: string;
  password: string;
  forgot: string;
  submit: string;
  checking: string;
  done: string;
  wrong: string;
  or: string;
  show: string;
  hide: string;
}

const DEFAULT_COPY: FallingPasswordCopy = {
  title: 'Welcome back',
  description: 'Sign in to reserve seats and open your invitation passes.',
  email: 'Email address',
  password: 'Password',
  forgot: 'Forgot password?',
  submit: 'Sign in',
  checking: 'Signing in',
  done: 'Welcome back',
  wrong: 'Wrong email or password. Try again.',
  or: 'or',
  show: 'Show password',
  hide: 'Hide password',
};

export interface FallingPasswordProps {
  onLogin: (login: { email: string; password: string }) => boolean | Promise<boolean>;
  onSuccess?: () => void;
  onForgot?: () => void;
  logo?: React.ReactNode;
  options?: FallingPasswordOption[];
  defaultEmail?: string;
  gravity?: number;
  bounce?: number;
  peek?: number;
  errorMessage?: string | null;
  copy?: Partial<FallingPasswordCopy>;
}

const SIZE = 9;
const R = SIZE / 2;
const PITCH = 14;
const PAD = 14;
const STEP = 1 / 180;
const CORNER = 15;
const JOIN_SEC = 0.34;
const MAX_VISIBLE_DOTS = 18;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Dot {
  id: number;
  mode: 'slot' | 'free' | 'join';
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  leaving: boolean;
  pos: Animated.ValueXY;
  scale: Animated.Value;
  opacity: Animated.Value;
}

const noise = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

export function FallingPassword({
  onLogin,
  onSuccess,
  onForgot,
  logo,
  options,
  defaultEmail = '',
  gravity = 1,
  bounce = 0.42,
  peek = 0.55,
  errorMessage,
  copy,
}: FallingPasswordProps) {
  const text = { ...DEFAULT_COPY, ...copy };
  const [phase, setPhase] = useState<Phase>('idle');
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  const [peekIndex, setPeekIndex] = useState<number | null>(null);
  const [dotList, setDotList] = useState<Dot[]>([]);

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const dotsRef = useRef<Dot[]>([]);
  const nextIdRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const caretOpacity = useRef(new Animated.Value(1)).current;
  const cardShake = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const lastTouchRef = useRef<{ x: number; y: number; at: number } | null>(null);

  const cardSizeRef = useRef<{ w: number; h: number }>({ w: 340, h: 420 });
  const fieldRectRef = useRef<Rect>({ left: 20, top: 196, right: 320, bottom: 244 });
  const submitRectRef = useRef<Rect>({ left: 20, top: 280, right: 320, bottom: 328 });
  const optionsRowYRef = useRef<number>(360);
  const optionRectsRef = useRef<Record<number, Rect>>({});

  const gravityRef = useRef(2700 * gravity);
  const restitutionRef = useRef(Math.min(0.9, Math.max(0, bounce)));
  gravityRef.current = 2700 * gravity;
  restitutionRef.current = Math.min(0.9, Math.max(0, bounce));

  const slotAt = useCallback((slotIndex: number): [number, number] => {
    const f = fieldRectRef.current;
    const maxSlots = Math.max(1, Math.floor((f.right - f.left - 56 - PAD) / PITCH));
    const visibleSlot = Math.min(slotIndex, maxSlots - 1);
    return [f.left + PAD + PITCH * (visibleSlot + 0.5), (f.top + f.bottom) / 2];
  }, []);

  const syncDotPositions = useCallback(
    (spare = 0) => {
      const f = fieldRectRef.current;
      const isInsideField = (x: number) => x > f.left + PAD - 1 && x < f.right - 44;

      for (const d of dotsRef.current) {
        if (d.mode === 'slot') {
          const [sx, sy] = slotAt(d.slot);
          d.x = sx;
          d.y = sy;
        }
        const on = d.mode === 'free' && d.t >= 0 ? spare : 0;
        const drawX = d.x + d.vx * on - R;
        const drawY = d.y - R;
        d.pos.setValue({ x: drawX, y: drawY });
        if (d.mode === 'slot' && !isInsideField(d.x)) {
          d.opacity.setValue(0);
        }
      }
    },
    [slotAt],
  );

  const stepPhysics = useCallback((free: Dot[]) => {
    const g = gravityRef.current;
    const e = restitutionRef.current;
    const cardW = cardSizeRef.current.w;
    const cardH = cardSizeRef.current.h;
    const solids: Rect[] = [submitRectRef.current, ...Object.values(optionRectsRef.current)];

    const hit = (d: Dot, nx: number, ny: number, depth: number) => {
      d.x += nx * depth;
      d.y += ny * depth;
      const into = d.vx * nx + d.vy * ny;
      if (into >= 0) return;
      const push = -into * (into < -60 ? 1 + e : 1);
      d.vx += nx * push;
      d.vy += ny * push;
    };

    const roll = (d: Dot, drag: number) => {
      d.vx = Math.sign(d.vx) * Math.max(0, Math.abs(d.vx) - drag * STEP);
    };

    for (const d of free) {
      d.vy += g * STEP;
      d.x += d.vx * STEP;
      d.y += d.vy * STEP;

      if (d.x < R) hit(d, 1, 0, R - d.x);
      if (d.x > cardW - R) hit(d, -1, 0, d.x - cardW + R);
      if (d.y > cardH - R) {
        hit(d, 0, -1, d.y - cardH + R);
        roll(d, 200);
      }

      const ox = d.x < CORNER ? CORNER : d.x > cardW - CORNER ? cardW - CORNER : d.x;
      const oy = cardH - CORNER;
      const out = Math.hypot(d.x - ox, d.y - oy);
      if (ox !== d.x && d.y > oy && out > CORNER - R && out > 0) {
        hit(d, (ox - d.x) / out, (oy - d.y) / out, out - CORNER + R);
      }

      for (const s of solids) {
        const corner = 6;
        const cx = Math.min(s.right - corner, Math.max(s.left + corner, d.x));
        const cy = Math.min(s.bottom - corner, Math.max(s.top + corner, d.y));
        const gap = Math.hypot(d.x - cx, d.y - cy);
        if (gap === 0 || gap >= corner + R) continue;
        const ny = (d.y - cy) / gap;
        hit(d, (d.x - cx) / gap, ny, corner + R - gap);
        if (ny < -0.99) roll(d, 24);
      }
    }

    for (let i = 0; i < free.length; i += 1) {
      for (let j = i + 1; j < free.length; j += 1) {
        const a = free[i];
        const b = free[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy);
        if (gap === 0 || gap >= SIZE) continue;
        const nx = dx / gap;
        const ny = dy / gap;
        const half = (SIZE - gap) / 2;
        a.x -= nx * half;
        a.y -= ny * half;
        b.x += nx * half;
        b.y += ny * half;
        const into = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (into >= 0) continue;
        const push = (-into * (1 + e)) / 2;
        a.vx -= nx * push;
        a.vy -= ny * push;
        b.vx += nx * push;
        b.vy += ny * push;
      }
    }
  }, []);

  const wakePhysics = useCallback(() => {
    if (frameRef.current !== null || !aliveRef.current) return;
    let last = performance.now();
    let spare = 0;
    let calm = 0;

    const run = (now: number) => {
      frameRef.current = null;
      if (!aliveRef.current) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      spare += dt;
      let busy = false;
      const f = fieldRectRef.current;

      for (const d of dotsRef.current) {
        d.t += dt;
        if (d.mode === 'free' && d.t < 0) busy = true;
        if (d.mode !== 'join') continue;
        const u = Math.min(1, Math.max(0, d.t / (JOIN_SEC - 0.08)));
        const k = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
        const [from, y] = slotAt(d.slot);
        d.x = from + ((f.left + f.right) / 2 - from) * k;
        d.y = y;
        if (u < 1) busy = true;
      }

      const free = dotsRef.current.filter((d) => d.mode === 'free' && d.t >= 0);
      while (spare >= STEP) {
        stepPhysics(free);
        spare -= STEP;
      }

      calm = free.some((d) => Math.hypot(d.vx, d.vy) > 24) ? 0 : calm + dt;
      syncDotPositions(spare);

      if (busy || (free.length > 0 && calm < 0.25)) {
        frameRef.current = requestAnimationFrame(run);
      }
    };

    frameRef.current = requestAnimationFrame(run);
  }, [slotAt, stepPhysics, syncDotPositions]);

  // Blinking gold caret
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(caretOpacity, {
          toValue: 1,
          duration: 480,
          useNativeDriver: true,
        }),
        Animated.timing(caretOpacity, {
          toValue: 0.12,
          duration: 480,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [caretOpacity]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, []);

  // Reconcile slot dots when password length changes
  useEffect(() => {
    const currentSlotCount = dotsRef.current.filter((d) => d.mode === 'slot').length;
    const targetCount = Math.min(password.length, MAX_VISIBLE_DOTS);

    for (let n = currentSlotCount; n < targetCount; n += 1) {
      const [x, y] = slotAt(n);
      const loose = dotsRef.current
        .filter((d) => d.mode === 'free' && !d.leaving)
        .sort((a, b) => b.y - a.y || a.id - b.id)[0];

      if (loose) {
        loose.leaving = true;
        Animated.parallel([
          Animated.timing(loose.scale, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.timing(loose.opacity, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
        ]).start(() => {
          dotsRef.current = dotsRef.current.filter((other) => other !== loose);
          if (aliveRef.current) setDotList([...dotsRef.current]);
        });
      }

      const newDot: Dot = {
        id: nextIdRef.current++,
        mode: 'slot',
        slot: n,
        x,
        y,
        vx: 0,
        vy: 0,
        t: 0,
        leaving: false,
        pos: new Animated.ValueXY({ x: x - R, y: y - R }),
        scale: new Animated.Value(0),
        opacity: new Animated.Value(shown ? 0 : 1),
      };
      dotsRef.current.push(newDot);

      Animated.spring(newDot.scale, {
        toValue: 1,
        tension: 260,
        friction: 18,
        useNativeDriver: true,
      }).start();
    }

    dotsRef.current = dotsRef.current.filter(
      (d) => d.mode === 'free' || d.slot < targetCount,
    );
    setDotList([...dotsRef.current]);
    syncDotPositions();

    const typedOne = targetCount - currentSlotCount === 1 && peek > 0 && !shown;
    if (typedOne) {
      setPeekIndex(targetCount - 1);
      const timer = setTimeout(() => setPeekIndex(null), peek * 1000);
      return () => clearTimeout(timer);
    }
    setPeekIndex(null);
    return undefined;
  }, [password, peek, shown, slotAt, syncDotPositions]);

  // Toggle visibility of slot dots when show/hide toggles
  useEffect(() => {
    for (const d of dotsRef.current) {
      if (d.mode === 'slot') {
        Animated.timing(d.opacity, {
          toValue: shown ? 0 : 1,
          duration: 120,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [shown]);

  const dropDots = useCallback(() => {
    const last = Math.max(
      0,
      ...dotsRef.current.filter((d) => d.mode !== 'free').map((d) => d.slot),
    );
    for (const d of dotsRef.current) {
      if (d.mode === 'free') continue;
      d.mode = 'free';
      d.t = -0.18 - (last - d.slot) * 0.025;
      d.vx = 230 + noise(d.id + 5) * 45;
      d.vy = -25;
      d.opacity.setValue(1);
      d.scale.setValue(1);
    }
    setDotList([...dotsRef.current]);
    wakePhysics();
  }, [wakePhysics]);

  const joinDots = useCallback(() => {
    const last = Math.max(1, password.length - 1);
    for (const d of dotsRef.current) {
      if (d.mode === 'free') {
        d.leaving = true;
        Animated.timing(d.opacity, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }).start(() => {
          dotsRef.current = dotsRef.current.filter((other) => other !== d);
        });
      } else {
        d.mode = 'join';
        d.t = -0.08 * (d.slot / last);
        Animated.timing(d.opacity, {
          toValue: 0,
          duration: 100,
          delay: JOIN_SEC * 1000,
          useNativeDriver: true,
        }).start();
      }
    }
    checkScale.setValue(0.25);
    Animated.spring(checkScale, {
      toValue: 1,
      tension: 320,
      friction: 20,
      delay: JOIN_SEC * 1000,
      useNativeDriver: true,
    }).start();
    wakePhysics();
  }, [checkScale, password.length, wakePhysics]);

  const handleSubmit = async () => {
    if (phase === 'checking' || phase === 'right') return;
    if (!password) {
      inputRef.current?.focus();
      return;
    }

    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    setPhase('checking');
    setPeekIndex(null);

    const answer = Promise.resolve()
      .then(() => onLogin({ email, password }))
      .catch(() => false);

    const [ok] = await Promise.all([answer, wait(380)]);
    if (!aliveRef.current) return;

    if (ok) {
      setShown(false);
      setFailed(false);
      setPhase('right');
      joinDots();
      await wait(900);
      if (aliveRef.current) onSuccess?.();
      return;
    }

    setShown(false);
    setFailed(true);
    setPhase('wrong');

    Animated.sequence([
      Animated.timing(cardShake, { toValue: -7, duration: 55, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(cardShake, { toValue: 7, duration: 60, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(cardShake, { toValue: -6, duration: 60, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(cardShake, { toValue: 6, duration: 60, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(cardShake, { toValue: 0, duration: 55, easing: Easing.linear, useNativeDriver: true }),
    ]).start();

    dropDots();
    setPassword('');
    await wait(420);
    if (aliveRef.current) {
      setPhase((now) => (now === 'wrong' ? 'idle' : now));
    }
  };

  const handleCardTouchMove = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    const y = e.nativeEvent.locationY;
    const now = performance.now();
    const was = lastTouchRef.current;
    lastTouchRef.current = { x, y, at: now };
    if (!was) return;

    const dt = Math.max(0.008, (now - was.at) / 1000);
    const vx = (x - was.x) / dt;
    const vy = (y - was.y) / dt;
    const length = (x - was.x) ** 2 + (y - was.y) ** 2;
    if (!length) return;
    const speed = Math.min(1, 560 / Math.max(1, Math.hypot(vx, vy)));

    for (const d of dotsRef.current) {
      if (d.mode !== 'free' || d.t < 0) continue;
      const u = Math.min(
        1,
        Math.max(0, ((d.x - was.x) * (x - was.x) + (d.y - was.y) * (y - was.y)) / length),
      );
      if (Math.hypot(d.x - was.x - u * (x - was.x), d.y - was.y - u * (y - was.y)) > R + 18) {
        continue;
      }
      const give = 0.55 + noise(d.id + 3) * 0.45;
      d.vx = vx * speed * give;
      d.vy = vy * speed * give - Math.hypot(vx, vy) * speed * (0.3 + noise(d.id + 7) * 0.35);
      wakePhysics();
    }
  };

  const onFieldLayout = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    fieldRectRef.current = { left: x, top: y, right: x + width, bottom: y + height };
    syncDotPositions();
  };

  const onSubmitLayout = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    submitRectRef.current = { left: x, top: y, right: x + width, bottom: y + height };
  };

  const busy = phase === 'checking' || phase === 'right';
  const [caretX, caretY] = slotAt(Math.min(password.length, MAX_VISIBLE_DOTS));

  return (
    <Animated.View
      onLayout={(e) => {
        cardSizeRef.current = {
          w: e.nativeEvent.layout.width,
          h: e.nativeEvent.layout.height,
        };
      }}
      onTouchMove={handleCardTouchMove}
      onTouchEnd={() => {
        lastTouchRef.current = null;
      }}
      style={[styles.card, { transform: [{ translateX: cardShake }] }]}
    >
      <View style={styles.headerRow}>
        {logo}
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{text.title}</Text>
          <Text style={styles.description}>{text.description}</Text>
        </View>
      </View>

      <Text style={styles.label}>{text.email}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="you@example.com"
        placeholderTextColor={colors.mutedSage}
        style={styles.input}
      />

      <View style={styles.passwordLabelRow}>
        <Text style={styles.label}>{text.password}</Text>
        {onForgot ? (
          <Pressable onPress={onForgot} hitSlop={8}>
            <Text style={styles.forgotLink}>{text.forgot}</Text>
          </Pressable>
        ) : null}
      </View>

      <View
        onLayout={onFieldLayout}
        style={[
          styles.passwordField,
          failed && styles.passwordFieldError,
          phase === 'right' && styles.passwordFieldSuccess,
        ]}
      >
        <TextInput
          ref={inputRef}
          value={password}
          onChangeText={(val) => {
            setPassword(val);
            setFailed(false);
          }}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          secureTextEntry={false}
          caretHidden={!shown}
          placeholder={password.length === 0 ? 'Enter password' : undefined}
          placeholderTextColor={colors.mutedSage}
          style={[
            styles.passwordInput,
            !shown && styles.passwordInputHidden,
          ]}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? text.hide : text.show}
          onPress={() => setShown((s) => !s)}
          style={styles.eyeBtn}
          hitSlop={8}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path
              d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"
              stroke={colors.gold}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx={12} cy={12} r={2.75} stroke={colors.gold} strokeWidth={1.8} />
            {!shown ? (
              <Path
                d="M4 20L20 4"
                stroke={colors.gold}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            ) : null}
          </Svg>
        </Pressable>

        {phase === 'right' ? (
          <View pointerEvents="none" style={styles.checkOverlay}>
            <Animated.View style={[styles.checkCircle, { transform: [{ scale: checkScale }] }]}>
              <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
                <Path
                  d="M3.5 8.5l3 3 6-7"
                  stroke={colors.obsidianBottom}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Animated.View>
          </View>
        ) : null}
      </View>

      <View style={styles.errorSlot}>
        {failed ? (
          <Text style={styles.errorText}>{errorMessage || text.wrong}</Text>
        ) : null}
      </View>

      <Pressable
        onLayout={onSubmitLayout}
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handleSubmit()}
        style={({ pressed }) => [styles.submitWrap, pressed && !busy && styles.pressed]}
      >
        <LinearGradient
          colors={[colors.goldLight, colors.goldMid, colors.goldLight]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.submitGradient}
        >
          {phase === 'checking' ? (
            <ActivityIndicator size="small" color={colors.textOnGold} />
          ) : null}
          <Text style={styles.submitLabel}>
            {phase === 'checking' ? text.checking : phase === 'right' ? text.done : text.submit}
          </Text>
        </LinearGradient>
      </Pressable>

      {options && options.length > 0 ? (
        <>
          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>{text.or}</Text>
            <View style={styles.orLine} />
          </View>
          <View
            onLayout={(e) => {
              optionsRowYRef.current = e.nativeEvent.layout.y;
            }}
            style={styles.optionsRow}
          >
            {options.map((opt, idx) => (
              <Pressable
                key={opt.label}
                onLayout={(e) => {
                  const { x, y, width, height } = e.nativeEvent.layout;
                  const top = optionsRowYRef.current + y;
                  optionRectsRef.current[idx] = {
                    left: x,
                    top,
                    right: x + width,
                    bottom: top + height,
                  };
                }}
                onPress={opt.onPress}
                style={({ pressed }) => [styles.optionBtn, pressed && styles.pressed]}
              >
                <Text style={styles.optionText}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {/* Floating Physics Dots & Caret Layer */}
      <View pointerEvents="none" style={styles.overlayLayer}>
        {dotList.map((d) => {
          const isPeeking = peekIndex !== null && d.mode === 'slot' && d.slot === peekIndex && !shown;
          return (
            <Animated.View
              key={d.id}
              style={[
                styles.dotWrap,
                {
                  transform: [
                    { translateX: d.pos.x },
                    { translateY: d.pos.y },
                    { scale: d.scale },
                  ],
                  opacity: d.opacity,
                },
              ]}
            >
              {isPeeking ? (
                <Text style={styles.peekLetter}>{password[d.slot]}</Text>
              ) : (
                <View style={styles.dotCircle} />
              )}
            </Animated.View>
          );
        })}

        {!busy && !shown && password.length > 0 ? (
          <Animated.View
            style={[
              styles.caret,
              {
                left: caretX - 3,
                top: caretY - 9,
                opacity: caretOpacity,
              },
            ]}
          />
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.serifRegular,
    fontSize: 30,
    lineHeight: 34,
    color: colors.ivory,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedSage,
    marginTop: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.4,
    color: colors.gold,
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    color: colors.ivory,
    fontSize: 15,
    marginBottom: spacing.md,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.gold,
    marginBottom: 6,
  },
  passwordField: {
    position: 'relative',
    minHeight: 48,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.sm,
    justifyContent: 'center',
  },
  passwordFieldError: {
    borderColor: colors.dangerBorder,
  },
  passwordFieldSuccess: {
    borderColor: colors.goldLight,
  },
  passwordInput: {
    minHeight: 48,
    paddingLeft: PAD,
    paddingRight: 44,
    color: colors.ivory,
    fontSize: 15,
  },
  passwordInputHidden: {
    color: 'transparent',
  },
  eyeBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorSlot: {
    minHeight: 22,
    justifyContent: 'center',
    marginTop: 6,
  },
  errorText: {
    fontSize: 12,
    color: '#F5B8B8',
  },
  submitWrap: {
    marginTop: spacing.xs,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
  submitGradient: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  submitLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textOnGold,
  },
  pressed: {
    opacity: 0.85,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.md,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
  },
  orText: {
    fontSize: 12,
    color: colors.mutedSage,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  optionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.obsidianBottom,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  optionText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.goldLight,
  },
  overlayLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  dotWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCircle: {
    width: SIZE,
    height: SIZE,
    borderRadius: R,
    backgroundColor: colors.gold,
  },
  peekLetter: {
    color: colors.ivory,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 18,
    width: 14,
    textAlign: 'center',
  },
  caret: {
    position: 'absolute',
    width: 1.5,
    height: 18,
    backgroundColor: colors.goldLight,
  },
});
