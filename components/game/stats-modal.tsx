import React, { useEffect } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { type ComputedPlayerStats } from '@/constants/game-storage';
import { useAppTheme } from '@/hooks/theme-context';

interface StatsModalProps {
  visible: boolean;
  stats: ComputedPlayerStats;
  playerName?: string;
  onClose: () => void;
}

const TURN_BUCKETS = ['1', '2', '3', '4', '5', '6+'] as const;

export function StatsModal({ visible, stats, playerName, onClose }: StatsModalProps) {
  const { palette } = useAppTheme();

  useEffect(() => {
    if (
      !visible ||
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const maxBucket = Math.max(
    1,
    ...TURN_BUCKETS.map((bucket) => stats.turnDistribution[bucket] || 0)
  );

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: palette.overlayBg }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleCluster}>
              <AppIcon name="bar-chart" size={22} color={palette.accent} />
              <Text style={[styles.title, { color: palette.titleText }]}>
                {playerName ? `${playerName}'s Stats` : 'Your Stats'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Close statistics"
            >
              <AppIcon name="x" size={20} color={palette.textMuted} />
            </TouchableOpacity>
          </View>

          {stats.gamesPlayed === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
                Solve your first daily puzzle to start tracking your streak and turn distribution!
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.grid}>
                <View style={[styles.statTile, { backgroundColor: palette.accentSoftBg }]}>
                  <Text style={[styles.statValue, { color: palette.titleText }]}>
                    {stats.gamesPlayed}
                  </Text>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
                    Played
                  </Text>
                </View>

                <View style={[styles.statTile, { backgroundColor: palette.accentSoftBg }]}>
                  <View style={styles.streakRow}>
                    <AppIcon name="flame" size={16} color={palette.warningColor} />
                    <Text style={[styles.statValue, { color: palette.titleText }]}>
                      {stats.currentStreak}
                    </Text>
                  </View>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
                    Streak
                  </Text>
                </View>

                <View style={[styles.statTile, { backgroundColor: palette.accentSoftBg }]}>
                  <Text style={[styles.statValue, { color: palette.titleText }]}>
                    {stats.bestStreak}
                  </Text>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>
                    Best Streak
                  </Text>
                </View>
              </View>

              <View style={styles.secondaryGrid}>
                <View style={styles.secondaryItem}>
                  <Text style={[styles.secondaryValue, { color: palette.textPrimary }]}>
                    {stats.averageTurns}
                  </Text>
                  <Text style={[styles.statLabel, { color: palette.textMuted }]}>Avg Turns</Text>
                </View>
                <View style={[styles.divider, { backgroundColor: palette.divider }]} />
                <View style={styles.secondaryItem}>
                  <Text style={[styles.secondaryValue, { color: palette.textPrimary }]}>
                    {stats.bestScore !== null ? stats.bestScore.toFixed(2) : '—'}
                  </Text>
                  <Text style={[styles.statLabel, { color: palette.textMuted }]}>Best Score</Text>
                </View>
                <View style={[styles.divider, { backgroundColor: palette.divider }]} />
                <View style={styles.secondaryItem}>
                  <Text style={[styles.secondaryValue, { color: palette.textPrimary }]}>
                    {stats.noHintRate}%
                  </Text>
                  <Text style={[styles.statLabel, { color: palette.textMuted }]}>No Hints</Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
                Turn Distribution
              </Text>
              <View style={styles.barsContainer}>
                {TURN_BUCKETS.map((bucket) => {
                  const count = stats.turnDistribution[bucket] || 0;
                  const pct = Math.max(8, Math.round((count / maxBucket) * 100));
                  return (
                    <View key={bucket} style={styles.barRow}>
                      <Text style={[styles.barLabel, { color: palette.textSecondary }]}>
                        {bucket}
                      </Text>
                      <View style={[styles.barTrack, { backgroundColor: palette.inputBg }]}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${count === 0 ? 8 : pct}%`,
                              backgroundColor:
                                count > 0 ? palette.accent : palette.surfaceBorder,
                            },
                          ]}
                        >
                          <Text style={styles.barCount}>{count}</Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: palette.accent }]}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={styles.doneBtnText}>DONE</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: 20,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  grid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statTile: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 2,
    letterSpacing: 0.4,
  },
  secondaryGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    marginBottom: 14,
  },
  secondaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  secondaryValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    width: 1,
    height: 28,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  barsContainer: {
    gap: 7,
    marginBottom: 16,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barLabel: {
    width: 24,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
  barTrack: {
    flex: 1,
    height: 24,
    borderRadius: 7,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    minWidth: 26,
  },
  barCount: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  doneBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
