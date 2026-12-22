import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';
import { AppIcon } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

export default function TabLayout() {
  const { palette } = useAppTheme();
  const insets = useSafeInsets();

  const nativeBottomPadding = Math.max(insets.bottom, 10);
  const webSafeBottomPadding =
    Platform.OS === 'web'
      ? ({ paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' } as unknown as ViewStyle)
      : { paddingBottom: nativeBottomPadding };

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.tabInactive,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: [
          {
            backgroundColor: palette.tabBarBg,
            borderTopColor: palette.tabBarBorder,
            borderTopWidth: 1,
            height: 'auto',
            minHeight: Platform.OS === 'web' ? 66 : 56 + nativeBottomPadding,
            paddingTop: 6,
          },
          webSafeBottomPadding,
        ],
        tabBarItemStyle: {
          paddingVertical: 4,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarIconStyle: {
          width: 24,
          height: 22,
          marginBottom: 0,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          lineHeight: 14,
          fontWeight: '700',
          marginTop: 2,
          marginBottom: 0,
          includeFontPadding: false,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Daily',
          tabBarIcon: ({ color }) => (
            <AppIcon
              name="calendar"
              size={20}
              color={typeof color === 'string' ? color : palette.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="rush"
        options={{
          title: 'Rush',
          tabBarIcon: ({ color }) => (
            <AppIcon
              name="zap"
              size={20}
              color={typeof color === 'string' ? color : palette.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="practice"
        options={{
          title: 'Practice',
          tabBarIcon: ({ color }) => (
            <AppIcon
              name="sparkles"
              size={20}
              color={typeof color === 'string' ? color : palette.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Leaderboard',
          tabBarIcon: ({ color }) => (
            <AppIcon
              name="trophy"
              size={20}
              color={typeof color === 'string' ? color : palette.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="about"
        options={{
          title: 'About',
          tabBarIcon: ({ color }) => (
            <AppIcon
              name="info"
              size={20}
              color={typeof color === 'string' ? color : palette.tabInactive}
            />
          ),
        }}
      />
    </Tabs>
  );
}
