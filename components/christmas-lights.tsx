import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

export interface ChristmasLightsProps {
  style?: StyleProp<ViewStyle>;
}

const BULB_PALETTE_LIGHT = ['#dc2626', '#d97706', '#2e7d32', '#0284c7'] as const;
const BULB_PALETTE_DARK = ['#f87171', '#fbbf24', '#4ade80', '#38bdf8'] as const;
const SWAG_DROPS = [2, 5, 2, 2, 5, 2, 2, 5, 2] as const;

/**
 * Subtle fairy-lights accent strip for native platforms (iOS/Android) and Jest.
 * Automatically hidden outside December 2026 via `useAppTheme().isChristmas`.
 */
export function ChristmasLights({ style }: ChristmasLightsProps) {
  const { scheme, isChristmas } = useAppTheme();

  if (!isChristmas) {
    return null;
  }

  const isDark = scheme === 'dark';
  const colors = isDark ? BULB_PALETTE_DARK : BULB_PALETTE_LIGHT;
  const wireColor = isDark ? 'rgba(134, 239, 172, 0.28)' : 'rgba(46, 125, 50, 0.26)';
  const capColor = isDark ? '#4b5563' : '#3f4f44';
  const haloOpacity = isDark ? 0.24 : 0.14;

  return (
    <View
      style={[styles.wrapper, style]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      testID="christmas-lights"
    >
      <View style={[styles.wire, { backgroundColor: wireColor }]} />
      <View style={styles.bulbRow}>
        {SWAG_DROPS.map((drop, index) => {
          const bulbColor = colors[index % colors.length];
          return (
            <View key={index} style={[styles.bulbNode, { marginTop: drop }]}>
              <View style={[styles.cap, { backgroundColor: capColor }]} />
              <View style={styles.bulbWrap}>
                <View
                  style={[
                    styles.halo,
                    { backgroundColor: bulbColor, opacity: haloOpacity },
                  ]}
                />
                <View style={[styles.bulb, { backgroundColor: bulbColor }]}>
                  <View style={styles.glint} />
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    height: 18,
    alignSelf: 'center',
    position: 'relative',
    justifyContent: 'flex-start',
  },
  wire: {
    position: 'absolute',
    top: 3,
    left: 6,
    right: 6,
    height: 1.5,
    borderRadius: 1,
  },
  bulbRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
  },
  bulbNode: {
    alignItems: 'center',
  },
  cap: {
    width: 3.5,
    height: 2.5,
    borderRadius: 1,
  },
  bulbWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -0.5,
  },
  halo: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  bulb: {
    width: 5.5,
    height: 7.5,
    borderRadius: 3.5,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 1.5,
    left: 1.2,
    width: 1.6,
    height: 2.2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
  },
});
