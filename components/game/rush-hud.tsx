import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import {
  formatRushScore,
  formatRushTimer,
  RUSH_MAX_SECONDS,
} from '@/constants/rush-utils';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

export interface RushTimeDelta {
  id: number;
  label: string;
  tone: 'gain' | 'loss';
}

interface RushHudProps {
  remainingMs: number;
  score: number;
  wordsSolved: number;
  currentStreak: number;
  wordNumber: number;
  timeDelta?: RushTimeDelta | null;
}

export function RushHud({
  remainingMs,
  score,
  wordsSolved,
  currentStreak,
  wordNumber,
  timeDelta,
}: RushHudProps) {
  const { palette } = useAppTheme();

  const maxMs = RUSH_MAX_SECONDS * 1000;
  const clampedMs = Math.max(0, Math.min(maxMs, remainingMs));
  const ratio = clampedMs / maxMs;
  const pct = Math.max(0, Math.min(100, ratio * 100));

  const isCritical = clampedMs <= 10000;
  const isLow = !isCritical && clampedMs <= 20000;

  const barColor = isCritical
    ? palette.errorColor
    : isLow
    ? palette.warningColor
    : palette.accent;

  const timerBg = isCritical
    ? palette.errorBg
    : isLow
    ? palette.warningBg
    : palette.accentSoftBg;

  const timerBorder = isCritical
    ? palette.errorBorder
    : isLow
    ? palette.warningBorder
    : palette.accentSoftBorder;

  const timerText = isCritical
    ? palette.errorText
    : isLow
    ? palette.warningText
    : palette.titleText;

  return (
    <View style={styles.wrapper} testID="rush-hud">
      <View style={styles.metricsRow}>
        {/* Score */}
        <View
          style={[
            styles.pill,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <Text style={[styles.pillLabel, { color: palette.textMuted }]}>SCORE</Text>
          <Text style={[styles.pillValue, { color: palette.titleText }]} testID="rush-score-value">
            {formatRushScore(score)}
          </Text>
        </View>

        {/* Solved / Word Counter */}
        <View
          style={[
            styles.pill,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <Text style={[styles.pillLabel, { color: palette.textMuted }]}>SOLVED</Text>
          <View style={styles.inlineRow}>
            <Text style={[styles.pillValue, { color: palette.textPrimary }]} testID="rush-words-value">
              {wordsSolved}
            </Text>
            {currentStreak >= 2 ? (
              <View
                style={[
                  styles.streakChip,
                  { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                ]}
                testID="rush-streak-badge"
              >
                <AppIcon name="flame" size={11} color={palette.warningColor} />
                <Text style={[styles.streakChipText, { color: palette.warningText }]}>
                  {currentStreak}
                </Text>
              </View>
            ) : (
              <Text style={[styles.wordNumText, { color: palette.textMuted }]}>#{wordNumber}</Text>
            )}
          </View>
        </View>

        {/* Countdown Clock */}
        <View
          style={[
            styles.timerPill,
            { backgroundColor: timerBg, borderColor: timerBorder },
          ]}
        >
          <View style={styles.timerLabelRow}>
            <AppIcon name="clock" size={11} color={timerText} />
            <Text style={[styles.pillLabel, { color: timerText }]}>TIME</Text>
            {timeDelta ? (
              <Text
                key={timeDelta.id}
                style={[
                  styles.deltaText,
                  {
                    color:
                      timeDelta.tone === 'gain' ? palette.successText : palette.errorText,
                  },
                ]}
                testID="rush-time-delta"
              >
                {timeDelta.label}
              </Text>
            ) : null}
          </View>
          <Text
            style={[styles.timerValue, { color: timerText }]}
            testID="rush-timer-value"
            accessibilityLabel={`Time remaining ${formatRushTimer(remainingMs)}`}
          >
            {formatRushTimer(remainingMs)}
          </Text>
        </View>
      </View>

      {/* Fuel gauge bar */}
      <View
        style={[
          styles.track,
          { backgroundColor: palette.divider, borderColor: palette.surfaceBorder },
        ]}
        accessible={false}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${pct}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    marginBottom: 4,
    gap: 8,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  pill: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerPill: {
    flex: 1.15,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  pillValue: {
    fontSize: 18,
    fontWeight: '900',
    marginTop: 1,
  },
  timerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerValue: {
    fontSize: 19,
    fontWeight: '900',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  deltaText: {
    fontSize: 11,
    fontWeight: '900',
    marginLeft: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  streakChipText: {
    fontSize: 11,
    fontWeight: '900',
  },
  wordNumText: {
    fontSize: 12,
    fontWeight: '700',
  },
  track: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
