import React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { hapticKeyPress } from '@/constants/haptics';
import { KEYBOARD_ROWS } from '@/constants/keyboard';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

interface GameKeyboardProps {
  onKeyPress: (key: string) => void;
  onClear?: () => void;
  isValidating?: boolean;
  disabled?: boolean;
}

export function GameKeyboard({
  onKeyPress,
  onClear,
  isValidating = false,
  disabled = false,
}: GameKeyboardProps) {
  const { palette } = useAppTheme();

  const handlePress = (key: string) => {
    if (disabled || isValidating) return;
    hapticKeyPress();
    onKeyPress(key);
  };

  const handleLongPressBackspace = () => {
    if (disabled || isValidating || !onClear) return;
    hapticKeyPress();
    onClear();
  };

  return (
    <View style={styles.keyboardContainer} testID="game-keyboard">
      {KEYBOARD_ROWS.map((row, rowIndex) => (
        <View
          key={rowIndex}
          style={[
            styles.keyboardRow,
            rowIndex === KEYBOARD_ROWS.length - 1 && styles.keyboardLastRow,
          ]}
        >
          {row.map((key) => {
            const isEnter = key === 'ENTER';
            const isBackspace = key === '⌫';
            const isSpecial = isEnter || isBackspace;

            const buttonColors = isEnter
              ? {
                  backgroundColor: palette.keySubmitBg,
                  borderColor: palette.keySubmitBg,
                }
              : isBackspace
              ? {
                  backgroundColor: palette.keySpecialBg,
                  borderColor: palette.keyBorder,
                }
              : {
                  backgroundColor: palette.keyBg,
                  borderColor: palette.keyBorder,
                };

            const textColor = isEnter
              ? palette.keySubmitText
              : isBackspace
              ? palette.keySpecialText
              : palette.keyText;

            const label = isEnter
              ? 'Submit guess'
              : isBackspace
              ? 'Backspace'
              : `Letter ${key}`;

            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.keyButton,
                  isSpecial && styles.specialKey,
                  buttonColors,
                  (disabled || isValidating) && styles.keyDisabled,
                ]}
                onPress={() => handlePress(key)}
                onLongPress={isBackspace && onClear ? handleLongPressBackspace : undefined}
                disabled={disabled || isValidating}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: disabled || isValidating, busy: isEnter && isValidating }}
              >
                {isEnter && isValidating ? (
                  <ActivityIndicator
                    size="small"
                    color={palette.keySubmitText}
                    testID="keyboard-validating-spinner"
                  />
                ) : (
                  <Text
                    style={[
                      styles.keyText,
                      isSpecial && styles.specialKeyText,
                      { color: textColor },
                    ]}
                  >
                    {key}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    paddingHorizontal: 4,
    marginBottom: 0,
  },
  keyboardRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 7,
  },
  keyboardLastRow: {
    marginBottom: 0,
  },
  keyButton: {
    borderRadius: 8,
    borderWidth: 1,
    marginHorizontal: 3,
    height: 48,
    minWidth: Platform.OS === 'android' ? 24 : 30,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 1,
  },
  keyText: {
    fontSize: 17,
    fontWeight: '700',
  },
  specialKey: {
    flex: 1.55,
  },
  specialKeyText: {
    fontSize: Platform.OS === 'android' ? 10 : 13,
    letterSpacing: Platform.OS === 'android' ? -0.5 : 0.3,
    fontWeight: '800',
  },
  keyDisabled: {
    opacity: 0.65,
  },
});
