import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export interface ChristmasSantaHatProps {
  width: number;
  height: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pure React Native miniature Santa hat for native platforms (iOS/Android) and Jest.
 * Uses simple layered shapes matching Word Frog's ink-outlined cartoon style.
 */
export function ChristmasSantaHat({ width, height, style }: ChristmasSantaHatProps) {
  const strokeWidth = Math.max(1.2, Math.min(2.2, width * 0.055));
  const brimWidth = width * 0.64;
  const brimHeight = height * 0.24;
  const pomSize = Math.max(5, width * 0.18);
  const crownHalfWidth = width * 0.27;
  const crownHeight = height * 0.62;

  return (
    <View
      style={[styles.container, { width, height }, style]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      testID="christmas-santa-hat"
    >
      {/* Red hat crown */}
      <View
        style={{
          position: 'absolute',
          left: width * 0.19,
          bottom: brimHeight * 0.65,
          width: 0,
          height: 0,
          borderLeftWidth: crownHalfWidth,
          borderRightWidth: crownHalfWidth,
          borderBottomWidth: crownHeight,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderBottomColor: '#d9383a',
          transform: [{ rotate: '12deg' }],
        }}
      />

      {/* Drooping tail toward the pom-pom */}
      <View
        style={{
          position: 'absolute',
          right: pomSize * 0.55,
          top: height * 0.22,
          width: width * 0.28,
          height: height * 0.22,
          borderRadius: height * 0.11,
          backgroundColor: '#d9383a',
          borderWidth: strokeWidth * 0.75,
          borderColor: '#2c3322',
          transform: [{ rotate: '28deg' }],
        }}
      />

      {/* Fluffy white pom-pom */}
      <View
        style={{
          position: 'absolute',
          right: width * 0.04,
          top: height * 0.34,
          width: pomSize,
          height: pomSize,
          borderRadius: pomSize / 2,
          backgroundColor: '#fffdf8',
          borderWidth: strokeWidth,
          borderColor: '#2c3322',
        }}
      />

      {/* Fluffy white brim */}
      <View
        style={{
          position: 'absolute',
          left: width * 0.13,
          bottom: height * 0.06,
          width: brimWidth,
          height: brimHeight,
          borderRadius: brimHeight / 2,
          backgroundColor: '#fffdf8',
          borderWidth: strokeWidth,
          borderColor: '#2c3322',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'visible',
  },
});
