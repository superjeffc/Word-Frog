import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ChristmasSantaHat } from '@/components/christmas-santa-hat';
import { useAppTheme } from '@/hooks/theme-context';

const FROG_FULL_SOURCE = require('../assets/images/frog.webp');
const FROG_HEAD_SOURCE = require('../assets/images/froghead.webp');

export interface FrogMascotProps {
  variant: 'full' | 'head';
  size: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Renders the Word Frog mascot image with an optional miniature Santa hat
 * while the December 2026 Christmas decoration is active.
 */
export function FrogMascot({ variant, size, style, testID }: FrogMascotProps) {
  const { isChristmas } = useAppTheme();

  const hatWidth = variant === 'head' ? size * 0.68 : size * 0.52;
  const hatHeight = hatWidth * 0.75;
  const hatLeft = variant === 'head' ? size * 0.2 : size * 0.25;
  const hatTop = variant === 'head' ? -size * 0.19 : -size * 0.07;

  return (
    <View
      style={[styles.container, { width: size, height: size }, style]}
      testID={testID}
    >
      <Image
        source={variant === 'full' ? FROG_FULL_SOURCE : FROG_HEAD_SOURCE}
        style={{ width: size, height: size, resizeMode: 'contain' }}
      />
      {isChristmas ? (
        <ChristmasSantaHat
          width={hatWidth}
          height={hatHeight}
          style={{
            position: 'absolute',
            left: hatLeft,
            top: hatTop,
            transform: [{ rotate: '6deg' }],
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'visible',
  },
});
