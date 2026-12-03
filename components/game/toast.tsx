import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
}

export function ToastBanner({ toast }: ToastBannerProps) {
  const { palette } = useAppTheme();
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!toast) {
      opacity.setValue(0);
      return;
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [toast, opacity]);

  if (!toast) return null;

  const toneStyles: Record<
    ToastTone,
    { bg: string; border: string; text: string; icon: AppIconName }
  > = {
    success: {
      bg: palette.accentSoftBg,
      border: palette.accentSoftBorder,
      text: palette.successText,
      icon: 'check-circle',
    },
    error: {
      bg: palette.errorBg,
      border: palette.errorBorder,
      text: palette.errorText,
      icon: 'x-circle',
    },
    warning: {
      bg: palette.warningBg,
      border: palette.warningBorder,
      text: palette.warningText,
      icon: 'alert-triangle',
    },
    info: {
      bg: palette.infoBg,
      border: palette.infoBorder,
      text: palette.infoText,
      icon: 'info',
    },
  };

  const styleConfig = toneStyles[toast.tone];

  return (
    <View style={styles.wrapper} pointerEvents="none">
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.pill,
          {
            opacity,
            backgroundColor: styleConfig.bg,
            borderColor: styleConfig.border,
          },
        ]}
      >
        <AppIcon name={styleConfig.icon} size={16} color={styleConfig.text} />
        <Text style={[styles.text, { color: styleConfig.text }]}>{toast.text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: 18,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 200,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    maxWidth: 420,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 4,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
});
