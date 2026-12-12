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
        <Text style={[styles.title, { color: palette.textPrimary }]} numberOfLines={1}>
          Yut
        </Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]} numberOfLines={1}>
          Korean board game by Jeff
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
        <AppIcon name="external-link" size={13} color={palette.accent} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1.5,
    marginTop: 0,
    marginBottom: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    padding: 2,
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
  title: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 19,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1.5,
    flexShrink: 0,
  },
  ctaText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
