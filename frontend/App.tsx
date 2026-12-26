import {
  CormorantGaramond_400Regular,
  CormorantGaramond_500Medium,
  CormorantGaramond_600SemiBold,
  useFonts,
} from '@expo-google-fonts/cormorant-garamond';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LuxuryBackground } from './src/components/LuxuryBackground';
import { AuthProvider } from './src/context/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_400Regular,
    CormorantGaramond_500Medium,
    CormorantGaramond_600SemiBold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <SafeAreaProvider>
        <LuxuryBackground>
          <StatusBar style="light" />
        </LuxuryBackground>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <LuxuryBackground>
        <AuthProvider>
          <StatusBar style="light" />
          <RootNavigator />
        </AuthProvider>
      </LuxuryBackground>
    </SafeAreaProvider>
  );
}
