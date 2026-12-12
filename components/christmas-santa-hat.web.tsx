import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { ChristmasSantaHatProps } from './christmas-santa-hat';

export type { ChristmasSantaHatProps };

/**
 * Crisp inline SVG miniature Santa hat for web, styled with Word Frog's
 * soft cartoon ink outline and warm cel-shaded palette.
 */
export function ChristmasSantaHat({ width, height, style }: ChristmasSantaHatProps) {
  return (
    <View
      style={[styles.container, { width, height }, style]}
      pointerEvents="none"
      accessible={false}
      testID="christmas-santa-hat"
    >
      <svg
        width={width}
        height={height}
        viewBox="0 0 64 48"
        fill="none"
        aria-hidden="true"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Red curved Santa hat body */}
        <path
          d="M 12 36 C 13 17, 22 6, 35 7 C 47 8, 54 15, 55 24 C 51 25, 46 23, 42 20 C 44 25, 46 30, 46 36 Z"
          fill="#d9383a"
          stroke="#2c3322"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* Soft highlight along left dome */}
        <path
          d="M 17 30 C 18 19, 24 12, 33 11"
          stroke="#f26b6b"
          strokeWidth={2.8}
          strokeLinecap="round"
          opacity={0.65}
        />

        {/* Subtle shadow tucked under drooping fold */}
        <path
          d="M 41 21 C 43 25, 44 29, 44.5 34"
          stroke="#b91c1c"
          strokeWidth={2.2}
          strokeLinecap="round"
          opacity={0.55}
        />

        {/* Fluffy white pom-pom */}
        <circle
          cx={55}
          cy={25}
          r={5.5}
          fill="#fffdf8"
          stroke="#2c3322"
          strokeWidth={2.4}
        />

        {/* Gently arched fluffy white brim */}
        <path
          d="M 9 39 C 8 35, 11 33, 16 33 C 23 31.5, 35 31.5, 42 33 C 47 33, 50 35, 49 39 C 48.5 42.5, 45 44, 40 43.5 C 33 42.2, 25 42.2, 18 43.5 C 13 44, 9.5 42.5, 9 39 Z"
          fill="#fffdf8"
          stroke="#2c3322"
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      </svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'visible',
  },
});
