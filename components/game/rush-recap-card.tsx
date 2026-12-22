import React from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import type { RushCompletionSummary } from '@/constants/game-storage';
import { formatElapsedTime } from '@/constants/game-utils';
import { formatRushScore } from '@/constants/rush-utils';
import { useAppTheme } from '@/hooks/theme-context';

interface RushRecapCardProps {
  summary: RushCompletionSummary;
  alreadyPlayedToday?: boolean;
  countdownText?: string;
  copiedRecently: boolean;
  // Daily Rush leaderboard submission props
  showNameSubmit?: boolean;
  hasSubmitted?: boolean;
  isSubmitting?: boolean;
  leaderboardName?: string;
  leaderboardNameError?: string | null;
  onChangeLeaderboardName?: (val: string) => void;
  onSubmitLeaderboard?: () => void;
  // Actions
  onShare: () => void;
  onOpenLeaderboard: () => void;
  onOpenDefinition: (word: string) => void;
  onPlayRandomRush: () => void;
  onPlayDailyRush?: () => void;
  hasCompletedDailyToday?: boolean;
}

export function RushRecapCard({
  summary,
  alreadyPlayedToday = false,
  countdownText,
  copiedRecently,
  showNameSubmit = false,
  hasSubmitted = false,
  isSubmitting = false,
  leaderboardName = '',
  leaderboardNameError = null,
  onChangeLeaderboardName,
  onSubmitLeaderboard,
  onShare,
  onOpenLeaderboard,
  onOpenDefinition,
  onPlayRandomRush,
  onPlayDailyRush,
  hasCompletedDailyToday = false,
}: RushRecapCardProps) {
  const { palette } = useAppTheme();
  const isDaily = summary.mode === 'daily';

  const heading = isDaily
    ? alreadyPlayedToday
      ? "Today's Daily Rush Complete!"
      : "Time's Up! Daily Rush Complete"
    : "Time's Up! Random Rush Complete";

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.surfaceBg, borderColor: palette.accentSoftBorder },
      ]}
      testID="rush-recap-card"
    >
      <Image
        source={require('../../assets/images/froghead.webp')}
        style={styles.mascot}
      />
      <Text style={[styles.heading, { color: palette.titleText }]}>{heading}</Text>

      {/* Big Score Hero */}
      <View
        style={[
          styles.heroScoreBox,
          { backgroundColor: palette.accentSoftBg, borderColor: palette.accentSoftBorder },
        ]}
      >
        <Text style={[styles.heroLabel, { color: palette.textMuted }]}>
          {isDaily ? 'DAILY RUSH SCORE' : 'RANDOM RUSH SCORE'}
        </Text>
        <Text style={[styles.heroValue, { color: palette.titleText }]} testID="rush-final-score">
          {formatRushScore(summary.score)}
        </Text>
      </View>

      {/* 3-Metric Breakdown */}
      <View
        style={[
          styles.statsGrid,
          { backgroundColor: palette.inputBg, borderColor: palette.divider },
        ]}
      >
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>
            {summary.wordsSolved}
          </Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
            {summary.wordsSolved === 1 ? 'Word' : 'Words'}
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: palette.divider }]} />
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>
            {summary.bestStreak}
          </Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>Best Streak</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: palette.divider }]} />
        <View style={styles.metric}>
          <Text style={[styles.metricValue, { color: palette.titleText }]}>
            {formatElapsedTime(summary.durationSeconds, 'short')}
          </Text>
          <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>Run Time</Text>
        </View>
      </View>

      {/* Sub-metrics row */}
      <Text style={[styles.subMetrics, { color: palette.textMuted }]}>
        {summary.guesses} {summary.guesses === 1 ? 'guess' : 'guesses'} · {summary.peeks}{' '}
        {summary.peeks === 1 ? 'peek' : 'peeks'} · {summary.skips}{' '}
        {summary.skips === 1 ? 'skip' : 'skips'}
      </Text>

      {/* Word Recap Chips (tap any word for definition) */}
      {summary.history.length > 0 ? (
        <View style={styles.historySection}>
          <Text style={[styles.historyLabel, { color: palette.textMuted }]}>
            WORDS PLAYED (TAP FOR DEFINITION)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.historyRow}
          >
            {summary.history.map((item, idx) => {
              const isSolved = item.outcome === 'solved';
              const isSkipped = item.outcome === 'skipped';
              const chipBg = isSolved
                ? palette.accentSoftBg
                : isSkipped
                ? palette.warningBg
                : palette.errorBg;
              const chipBorder = isSolved
                ? palette.accentSoftBorder
                : isSkipped
                ? palette.warningBorder
                : palette.errorBorder;
              const chipText = isSolved
                ? palette.accentText
                : isSkipped
                ? palette.warningText
                : palette.errorText;

              return (
                <TouchableOpacity
                  key={`${item.word}-${idx}`}
                  style={[
                    styles.historyChip,
                    { backgroundColor: chipBg, borderColor: chipBorder },
                  ]}
                  onPress={() => onOpenDefinition(item.word)}
                  accessibilityRole="button"
                  accessibilityLabel={`Look up definition of ${item.word}`}
                >
                  <AppIcon
                    name={isSolved ? 'check-circle' : isSkipped ? 'skip-forward' : 'clock'}
                    size={12}
                    color={chipText}
                  />
                  <Text style={[styles.historyChipText, { color: chipText }]}>{item.word}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Daily Rush Leaderboard Submission (only for freshly completed unnamed Daily runs) */}
      {isDaily && showNameSubmit && !hasSubmitted && onSubmitLeaderboard && onChangeLeaderboardName ? (
        <View style={styles.submitSection}>
          <TextInput
            style={[
              styles.leaderboardInput,
              {
                backgroundColor: palette.inputBg,
                borderColor: leaderboardNameError ? palette.errorBorder : palette.inputBorder,
                color: palette.inputText,
              },
            ]}
            placeholder="Enter Name for Rush Leaderboard"
            placeholderTextColor={palette.inputPlaceholder}
            value={leaderboardName}
            onChangeText={(val) => onChangeLeaderboardName(val.replace(/#/g, ''))}
            maxLength={12}
            onSubmitEditing={onSubmitLeaderboard}
          />
          {leaderboardNameError ? (
            <Text
              style={[styles.errorText, { color: palette.errorText }]}
              testID="rush-leaderboard-name-error"
              accessibilityRole="alert"
            >
              {leaderboardNameError}
            </Text>
          ) : null}
          <TouchableOpacity
            style={[
              styles.submitBtn,
              { backgroundColor: palette.accent },
              isSubmitting && { opacity: 0.7 },
            ]}
            onPress={onSubmitLeaderboard}
            disabled={isSubmitting}
            accessibilityRole="button"
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>SUBMIT RUSH SCORE</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : isDaily && hasSubmitted ? (
        <View style={styles.submittedRow}>
          <AppIcon name="check-circle" size={17} color={palette.successColor} />
          <Text style={[styles.submittedText, { color: palette.successText }]}>
            Posted to Daily Rush Leaderboard
          </Text>
        </View>
      ) : null}

      {/* Action Buttons Row */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[
            styles.secondaryBtn,
            { backgroundColor: palette.accentSoftBg, borderColor: palette.accentSoftBorder },
          ]}
          onPress={onOpenLeaderboard}
          accessibilityRole="button"
          testID="rush-view-leaderboard-btn"
        >
          <AppIcon name="trophy" size={15} color={palette.accent} />
          <Text style={[styles.secondaryBtnText, { color: palette.accentText }]}>
            Rush Ranks
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.shareBtn, { backgroundColor: palette.shareBg }]}
          onPress={onShare}
          accessibilityRole="button"
          testID="rush-share-btn"
        >
          <AppIcon
            name={copiedRecently ? 'check-circle' : 'share'}
            size={15}
            color={palette.shareText}
          />
          <Text style={[styles.shareBtnText, { color: palette.shareText }]}>
            {copiedRecently ? 'COPIED!' : 'SHARE'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Midnight countdown on Daily Rush */}
      {isDaily && countdownText ? (
        <View
          style={[
            styles.countdownRow,
            { backgroundColor: palette.inputBg, borderColor: palette.divider },
          ]}
        >
          <AppIcon name="clock" size={14} color={palette.textMuted} />
          <Text style={[styles.countdownLabel, { color: palette.textSecondary }]}>
            Next Daily Rush in{' '}
            <Text style={[styles.countdownValue, { color: palette.titleText }]}>
              {countdownText}
            </Text>
          </Text>
        </View>
      ) : null}

      {/* Keep Playing CTAs */}
      <View style={[styles.continueSection, { borderTopColor: palette.divider }]}>
        {!isDaily && !hasCompletedDailyToday && onPlayDailyRush ? (
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: palette.accent, marginBottom: 8 }]}
            onPress={onPlayDailyRush}
            accessibilityRole="button"
          >
            <AppIcon name="zap" size={16} color="#ffffff" />
            <Text style={styles.primaryBtnText}>PLAY TODAY&apos;S DAILY RUSH</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={[styles.continueText, { color: palette.textSecondary }]}>
          {isDaily
            ? 'Want another blitz? Keep rushing with unlimited random words!'
            : 'Ready to beat your personal best?'}
        </Text>
        <TouchableOpacity
          style={[
            styles.primaryBtn,
            {
              backgroundColor:
                !isDaily && !hasCompletedDailyToday ? palette.shareBg : palette.accent,
            },
          ]}
          onPress={onPlayRandomRush}
          accessibilityRole="button"
          testID="rush-play-random-btn"
        >
          <AppIcon name="play" size={15} color="#ffffff" />
          <Text style={styles.primaryBtnText}>
            {isDaily ? 'PLAY RANDOM RUSH' : 'RUSH AGAIN'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  mascot: {
    width: 44,
    height: 44,
    resizeMode: 'contain',
    marginBottom: 6,
  },
  heading: {
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 12,
  },
  heroScoreBox: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 2,
  },
  statsGrid: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    marginBottom: 6,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '900',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 26,
  },
  subMetrics: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 12,
  },
  historySection: {
    width: '100%',
    marginBottom: 12,
  },
  historyLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textAlign: 'center',
    marginBottom: 6,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
    flexGrow: 1,
    justifyContent: 'center',
  },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  historyChipText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  submitSection: {
    width: '100%',
    marginBottom: 12,
    gap: 8,
  },
  leaderboardInput: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  submitBtn: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submittedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
  submittedText: {
    fontSize: 13,
    fontWeight: '800',
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  countdownRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  countdownLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  countdownValue: {
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  continueSection: {
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 12,
    alignItems: 'center',
  },
  continueText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
