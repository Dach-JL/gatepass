import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme/colors';

interface LuxuryBackgroundProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function LuxuryBackground({ children, style }: LuxuryBackgroundProps) {
  return (
    <LinearGradient
      colors={[colors.emeraldTop, colors.emeraldMid, colors.obsidianBottom]}
      locations={[0, 0.42, 1]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[styles.container, style]}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
