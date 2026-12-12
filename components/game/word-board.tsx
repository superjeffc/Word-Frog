import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

interface WordBoardProps {
  targetWord: string;
  revealedPrefix: string;
  hintedLettersCount: number;
  userInput: string;
  isGameOver: boolean;
  isWin?: boolean;
  shakeTrigger: number;
  resetTrigger?: number | string;
}

const CONFETTI_SPECS = [
  { dx: -90, dy: -55, color: '#4caf50', size: 8 },
  { dx: -55, dy: -75, color: '#f59e0b', size: 7 },
  { dx: -20, dy: -65, color: '#0284c7', size: 9 },
  { dx: 18, dy: -78, color: '#ec4899', size: 7 },
  { dx: 58, dy: -68, color: '#22c55e', size: 8 },
  { dx: 92, dy: -50, color: '#fbbf24', size: 7 },
  { dx: -72, dy: -28, color: '#a855f7', size: 6 },
  { dx: 74, dy: -26, color: '#38bdf8', size: 6 },
];

const HOLIDAY_CONFETTI_SPECS = [
  { dx: -90, dy: -55, color: '#dc2626', size: 8 },
  { dx: -55, dy: -75, color: '#fbbf24', size: 7 },
  { dx: -20, dy: -65, color: '#2e7d32', size: 9 },
  { dx: 18, dy: -78, color: '#ef4444', size: 7 },
  { dx: 58, dy: -68, color: '#22c55e', size: 8 },
  { dx: 92, dy: -50, color: '#f59e0b', size: 7 },
  { dx: -72, dy: -28, color: '#38bdf8', size: 6 },
  { dx: 74, dy: -26, color: '#dc2626', size: 6 },
];

export function WordBoard({
  targetWord,
  revealedPrefix,
  hintedLettersCount,
  userInput,
  isGameOver,
  isWin = false,
  shakeTrigger,
  resetTrigger,
}: WordBoardProps) {
  const { width } = useWindowDimensions();
  const { palette, isChristmas } = useAppTheme();
  const confettiSpecs = isChristmas ? HOLIDAY_CONFETTI_SPECS : CONFETTI_SPECS;

  const [frogX] = useState(() => new Animated.Value(0));
  const [frogY] = useState(() => new Animated.Value(0));
  const [shakeX] = useState(() => new Animated.Value(0));
  const [popScale] = useState(() => new Animated.Value(1));
  const [confettiProgress] = useState(() => new Animated.Value(0));
  const prevRevealedLenRef = useRef(revealedPrefix.length);
  const prevShakeTriggerRef = useRef(shakeTrigger);

  const effectiveWidth = Math.min(width, MAX_CONTENT_WIDTH);
  const availableWidth = Math.max(240, effectiveWidth - 40);
  const wordLen = Math.max(1, targetWord.length);
  const tileSpace = availableWidth / wordLen;
  const dynamicTileSize = Math.min(48, tileSpace);
  const boxSize = Math.max(24, dynamicTileSize - 8);
  const dynamicFontSize = Math.max(14, boxSize * 0.58);

  const confirmedPrefix = targetWord
    ? targetWord.slice(0, revealedPrefix.length + hintedLettersCount)
    : revealedPrefix;
  const effectiveInput = userInput.startsWith(confirmedPrefix)
    ? userInput
    : confirmedPrefix + userInput;
  const prevTypedLenRef = useRef(effectiveInput.length);

  // Reset frog and shake cleanly when a new puzzle loads
  useEffect(() => {
    frogX.stopAnimation();
    frogY.stopAnimation();
    shakeX.stopAnimation();
    confettiProgress.stopAnimation();
    confettiProgress.setValue(0);
    const initialIndex = Math.max(0, revealedPrefix.length - 1);
    frogX.setValue(initialIndex * dynamicTileSize);
    frogY.setValue(0);
    shakeX.setValue(0);
    prevRevealedLenRef.current = revealedPrefix.length;
    prevShakeTriggerRef.current = shakeTrigger;
    prevTypedLenRef.current = effectiveInput.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetTrigger, targetWord]);

  // Animate frog hop whenever revealedPrefix advances (or window resizes)
  useEffect(() => {
    if (!targetWord) return;
    const nextIndex = Math.max(0, revealedPrefix.length - 1);
    const grew = revealedPrefix.length > prevRevealedLenRef.current;
    prevRevealedLenRef.current = revealedPrefix.length;

    if (grew) {
      Animated.spring(frogX, {
        toValue: nextIndex * dynamicTileSize,
        friction: 7,
        tension: 60,
        useNativeDriver: true,
      }).start();

      frogY.setValue(0);
      Animated.sequence([
        Animated.timing(frogY, {
          toValue: -32,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(frogY, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      frogX.setValue(nextIndex * dynamicTileSize);
    }
  }, [revealedPrefix, dynamicTileSize, targetWord, frogX, frogY]);

  // Celebratory frog bounce & confetti on win
  useEffect(() => {
    if (!isWin) return;
    confettiProgress.setValue(0);
    Animated.parallel([
      Animated.timing(confettiProgress, {
        toValue: 1,
        duration: 850,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(frogY, { toValue: -34, duration: 140, useNativeDriver: true }),
        Animated.timing(frogY, { toValue: 0, duration: 130, useNativeDriver: true }),
        Animated.timing(frogY, { toValue: -22, duration: 120, useNativeDriver: true }),
        Animated.timing(frogY, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]),
    ]).start();
  }, [isWin, confettiProgress, frogY]);

  // Horizontal shake on rejected/duplicate guess (only when trigger increments after mount)
  useEffect(() => {
    const incremented = shakeTrigger > prevShakeTriggerRef.current;
    prevShakeTriggerRef.current = shakeTrigger;
    if (!incremented) return;
    shakeX.setValue(0);
    Animated.sequence([
      Animated.timing(shakeX, { toValue: -8, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 8, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: -6, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 6, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shakeTrigger, shakeX]);

  // Subtle tile pop when a new letter is typed
  useEffect(() => {
    const typedLen = effectiveInput.length;
    if (typedLen > prevTypedLenRef.current) {
      popScale.setValue(0.92);
      Animated.spring(popScale, {
        toValue: 1,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }).start();
    }
    prevTypedLenRef.current = typedLen;
  }, [effectiveInput.length, popScale]);

  if (!targetWord) {
    return null;
  }

  return (
    <View style={styles.gameArea}>
      <Animated.View
        style={{
          width: targetWord.length * dynamicTileSize,
          position: 'relative',
          transform: [{ translateX: shakeX }],
        }}
      >
        {/* Celebratory confetti burst */}
        {isWin ? (
          <View style={styles.confettiLayer} pointerEvents="none">
            {confettiSpecs.map((spec, idx) => {
              const translateX = confettiProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, spec.dx],
              });
              const translateY = confettiProgress.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, spec.dy, spec.dy + 35],
              });
              const opacity = confettiProgress.interpolate({
                inputRange: [0, 0.2, 0.85, 1],
                outputRange: [0, 1, 1, 0],
              });
              return (
                <Animated.View
                  key={idx}
                  style={[
                    styles.confettiDot,
                    {
                      width: spec.size,
                      height: spec.size,
                      borderRadius: spec.size / 2,
                      backgroundColor: spec.color,
                      opacity,
                      transform: [{ translateX }, { translateY }],
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : null}

        {/* Animated Frog Mascot */}
        <Animated.View
          style={[
            styles.frogContainer,
            {
              width: dynamicTileSize,
              top: -(boxSize + 2),
              left: 0,
              transform: [{ translateX: frogX }, { translateY: frogY }],
            },
          ]}
          accessible={false}
        >
          <Image
            source={require('../../assets/images/frog.webp')}
            style={{ width: boxSize, height: boxSize, resizeMode: 'contain' }}
          />
        </Animated.View>

        {/* Letter Tiles */}
        <View style={styles.wordContainer}>
          {targetWord.split('').map((letter, index) => {
            const isRevealed = index < revealedPrefix.length;
            const isHint =
              index >= revealedPrefix.length &&
              index < revealedPrefix.length + hintedLettersCount;
            const isConfirmed = isRevealed || isHint;

            const typedChar = effectiveInput[index]?.toUpperCase();
            const isGuess = !isConfirmed && Boolean(typedChar);

            const activeIndex = effectiveInput.length;
            const isActiveCursor = !isConfirmed && index === activeIndex && !isGameOver;
            const isJustTyped = isGuess && index === activeIndex - 1;

            const displayChar = isConfirmed ? letter : typedChar || '';

            const tileStyle = isRevealed
              ? {
                  backgroundColor: palette.revealedBg,
                  borderColor: palette.revealedBorder,
                }
              : isHint
              ? {
                  backgroundColor: palette.hintBg,
                  borderColor: palette.hintBorder,
                  borderStyle: 'dashed' as const,
                  borderWidth: 2.5,
                }
              : isGuess
              ? {
                  backgroundColor: palette.guessBg,
                  borderColor: palette.guessBorder,
                  borderWidth: 2.5,
                }
              : isActiveCursor
              ? {
                  backgroundColor: palette.cursorBg,
                  borderColor: palette.cursorBorder,
                  borderWidth: 2.5,
                }
              : {
                  backgroundColor: palette.tileBg,
                  borderColor: palette.tileBorder,
                };

            const textColor = isRevealed
              ? palette.revealedText
              : isHint
              ? palette.hintText
              : isGuess
              ? palette.guessText
              : palette.textPrimary;

            const statusLabel = isRevealed
              ? 'revealed'
              : isHint
              ? 'hint'
              : isGuess
              ? 'typed'
              : isActiveCursor
              ? 'active'
              : 'empty';

            return (
              <Animated.View
                key={index}
                accessible={true}
                accessibilityLabel={`Letter ${index + 1}: ${displayChar || 'blank'}, ${statusLabel}`}
                style={[
                  styles.letterBox,
                  {
                    width: boxSize,
                    height: boxSize * 1.26,
                    marginHorizontal: 4,
                  },
                  tileStyle,
                  isJustTyped ? { transform: [{ scale: popScale }] } : null,
                ]}
              >
                <Text
                  style={[
                    styles.letterText,
                    { fontSize: dynamicFontSize, color: textColor },
                  ]}
                >
                  {displayChar}
                </Text>
              </Animated.View>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  gameArea: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 56,
    marginBottom: 14,
  },
  confettiLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  confettiDot: {
    position: 'absolute',
  },
  frogContainer: {
    position: 'absolute',
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  letterBox: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  letterText: {
    fontWeight: '800',
    textAlign: 'center',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
