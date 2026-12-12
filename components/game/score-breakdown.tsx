import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { formatElapsedTime } from '@/constants/game-utils';
import { useAppTheme } from '@/hooks/theme-context';

interface ScoreBreakdownProps {
  turnCount: number;
  elapsedSeconds: number;
  scoreDisplay: string;
  hintCount: number;
  isDaily?: boolean;
}

export function ScoreBreakdown({
  turnCount,
  elapsedSeconds,
  scoreDisplay,
  hintCount,
  isDaily = true,
}: ScoreBreakdownProps) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.grid,
          { backgroundColor: palette.accentSoftBg, borderColor: palette.accentSoftBorder },
        ]}
      >
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>{turnCount}</Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
            {turnCount === 1 ? 'Turn' : 'Turns'}
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: palette.accentSoftBorder }]} />
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>
            {formatElapsedTime(elapsedSeconds, 'short')}
          </Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>Time</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: palette.accentSoftBorder }]} />
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>{scoreDisplay}</Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>Score</Text>
        </View>
      </View>

      {hintCount > 0 ? (
        <View
          style={[
            styles.penaltyNote,
            { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
          ]}
        >
          <AppIcon name="alert-triangle" size={14} color={palette.warningColor} />
          <Text style={[styles.penaltyText, { color: palette.warningText }]}>
            Includes {hintCount} hint {hintCount === 1 ? 'penalty' : 'penalties'}
            {isDaily ? ' (ranks below no-hint solves)' : ''}.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 2,
    letterSpacing: 0.4,
  },
  divider: {
    width: 1,
    height: 30,
    opacity: 0.5,
  },
  penaltyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  penaltyText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
});
