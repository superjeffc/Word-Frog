import React from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

export const YUT_APP_URL = 'https://yut.superjeffc.com';

interface YutPromoCardProps {
  onOpenError?: () => void;
}

export function YutPromoCard({ onOpenError }: YutPromoCardProps) {
  const { palette } = useAppTheme();

  const handleOpenYut = () => {
    Linking.openURL(YUT_APP_URL).catch(() => {
      onOpenError?.();
    });
  };

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: palette.surfaceBg,
          borderColor: palette.surfaceBorder,
        },
      ]}
      onPress={handleOpenYut}
      activeOpacity={0.8}
      accessibilityRole="link"
      accessibilityLabel="Play Yut, another game by Jeff. Opens yut.superjeffc.com"
      testID="yut-promo-link"
    >
      <View
        style={[
          styles.iconWrap,
          {
            backgroundColor: palette.scheme === 'dark' ? '#e6f4fa' : '#eaf7fc',
            borderColor: palette.scheme === 'dark' ? palette.surfaceBorder : '#bae6fd',
          },
        ]}
      >
        <Image
          source={require('../../assets/images/yut-icon.webp')}
          style={styles.icon}
          accessible={false}
        />
      </View>

      <View style={styles.textColumn}>
        <Text style={[styles.eyebrow, { color: palette.textMuted }]}>ANOTHER GAME BY JEFF</Text>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Yut</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Korean strategy board game — play vs AI or online
        </Text>
      </View>

      <View
        style={[
          styles.ctaPill,
          {
            backgroundColor: palette.accentSoftBg,
            borderColor: palette.accentSoftBorder,
          },
        ]}
      >
        <Text style={[styles.ctaText, { color: palette.accentText }]}>Play</Text>
        <AppIcon name="external-link" size={14} color={palette.accent} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    marginTop: 2,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  iconWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  icon: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginTop: 1,
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1.5,
    flexShrink: 0,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
