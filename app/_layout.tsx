import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks/theme-context';
import { ThemePreferenceProvider } from '@/hooks/theme-provider';
import { useWebSessionFreshness } from '@/hooks/use-web-session-freshness';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { scheme, palette } = useAppTheme();
  useWebSessionFreshness();

  const navigationTheme =
    scheme === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            primary: palette.accent,
            background: palette.pageBg,
            card: palette.tabBarBg,
            text: palette.textPrimary,
            border: palette.tabBarBorder,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            primary: palette.accent,
            background: palette.pageBg,
            card: palette.tabBarBg,
            text: palette.textPrimary,
            border: palette.tabBarBorder,
          },
        };

  return (
    <ThemeProvider value={navigationTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemePreferenceProvider>
        <RootNavigator />
      </ThemePreferenceProvider>
    </SafeAreaProvider>
  );
}
