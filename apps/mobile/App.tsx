import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { colors } from './src/theme/colors';

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.card}>
        <Text style={styles.brand}>GATEPASS</Text>
        <Text style={styles.subtitle}>Mobile-first Event Ticketing & Entry Management</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Sprint 0 Baseline Ready</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.navy,
    letterSpacing: 1.5,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
  },
  badge: {
    marginTop: 20,
    backgroundColor: colors.indigo,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  badgeText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '600',
  },
});
