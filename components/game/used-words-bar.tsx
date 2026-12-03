import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

interface UsedWordsBarProps {
  usedWords: string[];
}

export function UsedWordsBar({ usedWords }: UsedWordsBarProps) {
  const { palette } = useAppTheme();

  if (usedWords.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: palette.textMuted }]}>Words Used:</Text>
        <Text style={[styles.count, { color: palette.textMuted }]}>({usedWords.length})</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {usedWords.map((word) => (
          <View
            key={word}
            style={[
              styles.chip,
              { backgroundColor: palette.chipBg, borderColor: palette.chipBorder },
            ]}
          >
            <Text style={[styles.chipText, { color: palette.chipText }]}>{word}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 6,
  },
  title: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  count: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    flexGrow: 1,
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
