import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { ChristmasLights } from '@/components/christmas-lights';
import { SeoHead } from '@/components/seo-head';
import { AppIcon } from '@/components/ui/app-icon';
import {
  formatDisplayDate,
  formatElapsedTime,
  resolveLeaderboardSolveDetails,
} from '@/constants/game-utils';
import {
  getActivePlayerName,
  getCleanName,
  isSamePlayerIdentity,
} from '@/constants/player-identity';
import { formatRushScore } from '@/constants/rush-utils';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const API_URL = 'https://wordfrogleaderboard.superjeffc.com';
const WORD_OF_DAY_API_URL = 'https://wordfrogwordoftheday.superjeffc.com';
const LEADERBOARD_FETCH_TIMEOUT_MS = 10000;
const WORD_LENGTH_FETCH_TIMEOUT_MS = 5000;
const RESUME_REFRESH_DEBOUNCE_MS = 15000;
const STUCK_IN_FLIGHT_RETRY_MS = 1500;

type LeaderboardMode = 'daily' | 'rush';

interface LeaderboardPlayer {
  username: string;
  score: number;
  // Daily Classic fields
  turns?: number | null;
  elapsed_seconds?: number | null;
  hints?: number | null;
  // Daily Rush fields
  words_solved?: number | null;
  best_streak?: number | null;
  guesses?: number | null;
  peeks?: number | null;
  skips?: number | null;
  duration_seconds?: number | null;
}

interface UserRankInfo extends LeaderboardPlayer {
  rank: number;
}

interface LeaderboardPayload {
  players: LeaderboardPlayer[];
  stats: {
    total_today: number;
    total_all_time: number;
  };
  user_rank?: UserRankInfo | null;
}

const EMPTY_PAYLOAD: LeaderboardPayload = {
  players: [],
  stats: { total_today: 0, total_all_time: 0 },
  user_rank: null,
};

const LeaderboardScreen = () => {
  const { palette, isChristmas } = useAppTheme();
  const insets = useSafeInsets();
  const searchParams = useLocalSearchParams<{ tab?: string }>();

  const initialMode: LeaderboardMode = searchParams?.tab === 'rush' ? 'rush' : 'daily';

  const [boardMode, setBoardMode] = useState<LeaderboardMode>(initialMode);
  const [data, setData] = useState<LeaderboardPayload>(EMPTY_PAYLOAD);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [showRefreshedText, setShowRefreshedText] = useState(false);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);
  const [todayWordLength, setTodayWordLength] = useState<number | null>(null);
  // On web, keep SSR and initial client hydration text identical to avoid React #418 date mismatch
  const [displayDate, setDisplayDate] = useState(() =>
    Platform.OS === 'web' ? '' : formatDisplayDate(new Date().toLocaleDateString('en-CA'))
  );

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLoadedRef = useRef(false);
  const isMountedRef = useRef(true);
  const boardModeRef = useRef<LeaderboardMode>(initialMode);
  const fetchedWordLenDateRef = useRef<string | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const inFlightStartedAtRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const savedNameRef = useRef('');
  const lastFetchedAtRef = useRef(0);
  const lastFetchedDateRef = useRef<string | null>(null);
  const fetchErrorRef = useRef(false);

  const fetchTodayWordLength = useCallback(async (localDate: string) => {
    if (fetchedWordLenDateRef.current === localDate) return;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const abortTimer = controller
      ? setTimeout(() => controller.abort(), WORD_LENGTH_FETCH_TIMEOUT_MS)
      : null;
    try {
      const response = await fetch(`${WORD_OF_DAY_API_URL}/getword?date=${localDate}`, {
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!response.ok) return;
      const json = await response.json();
      if (isMountedRef.current && typeof json?.word === 'string' && json.word.length > 0) {
        fetchedWordLenDateRef.current = localDate;
        setTodayWordLength(json.word.length);
      }
    } catch {
      // Non-critical fallback metadata for legacy score estimation
    } finally {
      if (abortTimer !== null) {
        clearTimeout(abortTimer);
      }
    }
  }, []);

  const fetchLeaderboard = useCallback(
    async (playerIdentity?: string, modeOverride?: LeaderboardMode) => {
      const targetMode = modeOverride ?? boardModeRef.current;
      const requestId = ++requestIdRef.current;
      activeAbortRef.current?.abort();

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      activeAbortRef.current = controller;
      inFlightStartedAtRef.current = Date.now();

      const fetchTimeoutId = controller
        ? setTimeout(() => controller.abort(), LEADERBOARD_FETCH_TIMEOUT_MS)
        : null;

      try {
        if (!hasLoadedRef.current) setLoading(true);
        fetchErrorRef.current = false;
        setFetchError(false);

        const localDate = new Date().toLocaleDateString('en-CA');
        setDisplayDate(formatDisplayDate(localDate));

        const usernameQuery = playerIdentity
          ? `&username=${encodeURIComponent(playerIdentity)}`
          : '';
        const path = targetMode === 'rush' ? '/rush-leaderboard' : '/leaderboard';
        const endpoint = `${path}?date=${localDate}&v=2${usernameQuery}`;

        const response = await fetch(`${API_URL}${endpoint}`, {
          ...(controller ? { signal: controller.signal } : {}),
          ...(Platform.OS === 'web' ? { cache: 'no-store' as RequestCache } : {}),
        });

        if (!response.ok) {
          throw new Error(`Server responded with status: ${response.status}`);
        }

        const json = await response.json();
        if (!isMountedRef.current || requestIdRef.current !== requestId) return;

        const players: LeaderboardPlayer[] = Array.isArray(json.players)
          ? json.players
          : Array.isArray(json)
          ? json
          : [];
        const userRank: UserRankInfo | null = json.user_rank ?? null;

        setData({
          players,
          stats: json.stats || { total_today: 0, total_all_time: 0 },
          user_rank: userRank,
        });

        // Only fetch today's word length in the background for Daily Classic legacy estimates
        if (targetMode === 'daily') {
          const needsLegacyEstimate =
            players.some((p) => p.turns == null) || Boolean(userRank && userRank.turns == null);
          if (needsLegacyEstimate) {
            fetchTodayWordLength(localDate);
          }
        }

        hasLoadedRef.current = true;
        fetchErrorRef.current = false;
        lastFetchedAtRef.current = Date.now();
        lastFetchedDateRef.current = localDate;

        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        setShowRefreshedText(true);
        timeoutRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            setShowRefreshedText(false);
          }
        }, 1500);
      } catch (error) {
        if (!isMountedRef.current || requestIdRef.current !== requestId) return;
        console.error('Error fetching leaderboard:', error);
        fetchErrorRef.current = true;
        setFetchError(true);
      } finally {
        if (fetchTimeoutId !== null) {
          clearTimeout(fetchTimeoutId);
        }
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
          inFlightStartedAtRef.current = null;
        }
        if (isMountedRef.current && requestIdRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchTodayWordLength]
  );

  // Respect explicit route param changes (e.g. navigating from Rush Recap -> Rush Ranks)
  useEffect(() => {
    if (searchParams?.tab === 'rush' && boardModeRef.current !== 'rush') {
      boardModeRef.current = 'rush';
      setBoardMode('rush');
      setExpandedRowKey(null);
      hasLoadedRef.current = false;
      setData(EMPTY_PAYLOAD);
      fetchLeaderboard(savedNameRef.current, 'rush');
    } else if (searchParams?.tab === 'daily' && boardModeRef.current !== 'daily') {
      boardModeRef.current = 'daily';
      setBoardMode('daily');
      setExpandedRowKey(null);
      hasLoadedRef.current = false;
      setData(EMPTY_PAYLOAD);
      fetchLeaderboard(savedNameRef.current, 'daily');
    }
  }, [searchParams?.tab, fetchLeaderboard]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
      inFlightStartedAtRef.current = null;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadActiveAndFetch = () => {
        getActivePlayerName()
          .then((name) => {
            if (!active) return;
            savedNameRef.current = name;
            setSavedName(name);
            fetchLeaderboard(name, boardModeRef.current);
          })
          .catch(() => {
            if (!active) return;
            savedNameRef.current = '';
            fetchLeaderboard('', boardModeRef.current);
          });
      };

      const handleResume = ({ force = false } = {}) => {
        if (!active) return;
        const now = Date.now();
        const today = new Date().toLocaleDateString('en-CA');
        const isDayRollover =
          lastFetchedDateRef.current !== null && lastFetchedDateRef.current !== today;
        const isStuckInFlight =
          inFlightStartedAtRef.current !== null &&
          now - inFlightStartedAtRef.current >= STUCK_IN_FLIGHT_RETRY_MS;
        const isStale = now - lastFetchedAtRef.current >= RESUME_REFRESH_DEBOUNCE_MS;
        const needsRecovery = !hasLoadedRef.current || fetchErrorRef.current || isStuckInFlight;

        if (force || isDayRollover || needsRecovery || isStale) {
          loadActiveAndFetch();
        }
      };

      loadActiveAndFetch();

      if (Platform.OS === 'web') {
        const handleVisibilityOrFocus = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            handleResume();
          }
        };
        const handlePageShow = (event?: Event) => {
          const persisted = Boolean((event as { persisted?: boolean } | undefined)?.persisted);
          handleResume({ force: persisted });
        };
        const handleOnline = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            handleResume({ force: true });
          }
        };

        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('pageshow', handlePageShow);
          window.addEventListener('focus', handleVisibilityOrFocus);
          window.addEventListener('online', handleOnline);
        }

        return () => {
          active = false;
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
          }
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('pageshow', handlePageShow);
            window.removeEventListener('focus', handleVisibilityOrFocus);
            window.removeEventListener('online', handleOnline);
          }
        };
      }

      const subscription = AppState.addEventListener('change', (nextAppState) => {
        if (nextAppState === 'active') {
          handleResume();
        }
      });

      return () => {
        active = false;
        subscription.remove();
      };
    }, [fetchLeaderboard])
  );

  const handleSelectMode = (nextMode: LeaderboardMode) => {
    if (nextMode === boardMode) return;
    boardModeRef.current = nextMode;
    setBoardMode(nextMode);
    setExpandedRowKey(null);
    hasLoadedRef.current = false;
    setData(EMPTY_PAYLOAD);
    setLoading(true);
    setFetchError(false);
    fetchErrorRef.current = false;
    fetchLeaderboard(savedNameRef.current, nextMode);
  };

  const onRefresh = useCallback(() => {
    if (hasLoadedRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setRefreshing(false);
    }
    fetchLeaderboard(savedNameRef.current, boardModeRef.current);
  }, [fetchLeaderboard]);

  const formatDisplayName = (rawName: string): string => getCleanName(rawName);

  const getPodiumColor = (rankIndex: number): string | null => {
    if (rankIndex === 0) return palette.gold;
    if (rankIndex === 1) return palette.silver;
    if (rankIndex === 2) return palette.bronze;
    return null;
  };

  const toggleRow = (rowKey: string) => {
    setExpandedRowKey((prev) => (prev === rowKey ? null : rowKey));
  };

  const renderScoreRow = (
    item: LeaderboardPlayer,
    rankNumber: number,
    rowKey: string,
    isMe: boolean,
    podiumColor: string | null
  ) => {
    const displayName = formatDisplayName(item.username);
    const isRush = boardMode === 'rush';
    const displayScore = isRush
      ? formatRushScore(item.score ?? 0)
      : item.score !== undefined && item.score !== null
      ? item.score.toFixed(2)
      : '0.00';
    const exactScore =
      item.score !== undefined && item.score !== null ? item.score.toFixed(4) : '0.0000';
    const isExpanded = expandedRowKey === rowKey;
    const details =
      isExpanded && !isRush ? resolveLeaderboardSolveDetails(item, todayWordLength) : null;
    const rushWordsSolved = item.words_solved ?? 0;
    const rushBestStreak = item.best_streak ?? 0;
    const rushGuesses = item.guesses ?? 0;
    const rushPeeks = item.peeks ?? 0;
    const rushSkips = item.skips ?? 0;
    const rushDuration = item.duration_seconds ?? 60;

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => toggleRow(rowKey)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        accessibilityLabel={
          isRush
            ? `${displayName}, rank ${rankNumber}, ${displayScore} points, ${rushWordsSolved} words. Tap for run details.`
            : `${displayName}, rank ${rankNumber}, score ${displayScore}. Tap for turn and time details.`
        }
        testID={`leaderboard-row-${rowKey}`}
        style={[
          styles.rowCard,
          {
            backgroundColor: isMe ? palette.myRowBg : palette.surfaceBg,
            borderColor: isMe ? palette.myRowBorder : palette.surfaceBorder,
          },
        ]}
      >
        <View style={styles.rowHeader}>
          <View style={styles.rankContainer}>
            {podiumColor ? (
              <View style={styles.podiumRank}>
                <AppIcon name="award" size={18} color={podiumColor} />
                <Text style={[styles.rankText, { color: podiumColor, fontSize: 18 }]}>
                  {rankNumber}
                </Text>
              </View>
            ) : (
              <Text
                style={[
                  styles.rankText,
                  { color: isMe ? palette.titleText : palette.textMuted },
                ]}
              >
                #{rankNumber}
              </Text>
            )}
          </View>

          <View style={styles.usernameContainer}>
            <Text
              style={[
                styles.username,
                { color: isMe ? palette.titleText : palette.textPrimary },
                isMe && styles.myText,
              ]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {isMe ? (
              <View style={[styles.youBadge, { backgroundColor: palette.youBadgeBg }]}>
                <Text style={[styles.youBadgeText, { color: palette.youBadgeText }]}>YOU</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.scoreCluster}>
            {isRush ? (
              <View
                style={[
                  styles.wordsPill,
                  { backgroundColor: palette.accentSoftBg, borderColor: palette.accentSoftBorder },
                ]}
              >
                <Text style={[styles.wordsPillText, { color: palette.accentText }]}>
                  {rushWordsSolved}w
                </Text>
              </View>
            ) : null}
            <Text style={[styles.scoreText, { color: palette.accentText }]}>{displayScore}</Text>
            <AppIcon
              name={isExpanded ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={palette.textMuted}
            />
          </View>
        </View>

        {isExpanded && isRush ? (
          <View
            style={[styles.detailsTray, { borderTopColor: palette.divider }]}
            testID={`leaderboard-details-${rowKey}`}
          >
            <View style={styles.detailsGrid}>
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Words</Text>
                <Text style={[styles.detailValue, { color: palette.textPrimary }]}>
                  {rushWordsSolved}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Streak</Text>
                <Text style={[styles.detailValue, { color: palette.textPrimary }]}>
                  {rushBestStreak}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Guesses</Text>
                <Text style={[styles.detailValue, { color: palette.textPrimary }]}>
                  {rushGuesses}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Time</Text>
                <Text style={[styles.detailValue, { color: palette.accentText }]}>
                  {formatElapsedTime(rushDuration, 'short')}
                </Text>
              </View>
            </View>
            {rushPeeks > 0 || rushSkips > 0 ? (
              <Text style={[styles.estimatedNote, { color: palette.textMuted }]}>
                Peeks: {rushPeeks} · Skips: {rushSkips}
              </Text>
            ) : null}
          </View>
        ) : isExpanded && details ? (
          <View
            style={[styles.detailsTray, { borderTopColor: palette.divider }]}
            testID={`leaderboard-details-${rowKey}`}
          >
            <View style={styles.detailsGrid}>
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Turns</Text>
                <Text style={[styles.detailValue, { color: palette.textPrimary }]}>
                  {details.turnsLabel}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Time</Text>
                <Text style={[styles.detailValue, { color: palette.textPrimary }]}>
                  {details.timeLabel}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Hints</Text>
                <Text
                  style={[
                    styles.detailValue,
                    { color: details.usedHints ? palette.warningText : palette.textPrimary },
                  ]}
                >
                  {details.hintsLabel}
                </Text>
              </View>
              <View style={[styles.detailDivider, { backgroundColor: palette.divider }]} />
              <View style={styles.detailMetric}>
                <Text style={[styles.detailLabel, { color: palette.textMuted }]}>Exact</Text>
                <Text style={[styles.detailValue, { color: palette.accentText }]}>
                  {exactScore}
                </Text>
              </View>
            </View>
            {details.isEstimated ? (
              <Text style={[styles.estimatedNote, { color: palette.textMuted }]}>
                Estimated from score (older app submission)
              </Text>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderItem = ({ item, index }: { item: LeaderboardPlayer; index: number }) => {
    const isMe = Boolean(savedName && isSamePlayerIdentity(item.username || '', savedName));
    const podiumColor = getPodiumColor(index);
    const rowKey = `top-${index}-${item.username}`;
    return renderScoreRow(item, index + 1, rowKey, isMe, podiumColor);
  };

  const isAlreadyInTopList = Boolean(
    savedName &&
      data.players.some((player) => isSamePlayerIdentity(player.username || '', savedName))
  );

  const showPinnedUserRank = Boolean(
    data.user_rank && !isAlreadyInTopList && savedName && data.user_rank.rank > 10
  );

  const isRushMode = boardMode === 'rush';

  const renderStatsHeader = () => (
    <View>
      <View
        style={[
          styles.statsHeader,
          {
            backgroundColor: palette.surfaceBg,
            borderColor: palette.surfaceBorder,
          },
        ]}
      >
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: palette.titleText }]}>
            {data.stats?.total_today || 0}
          </Text>
          <Text style={[styles.statLabel, { color: palette.textMuted }]}>
            {isRushMode ? 'Rush Runs Today' : 'Solves Today'}
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: palette.divider }]} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: palette.titleText }]}>
            {data.stats?.total_all_time || 0}
          </Text>
          <Text style={[styles.statLabel, { color: palette.textMuted }]}>
            {isRushMode ? 'All Time Runs' : 'All Time Solves'}
          </Text>
        </View>
      </View>
      {data.players.length > 0 ? (
        <Text style={[styles.tapHint, { color: palette.textMuted }]}>
          {isRushMode
            ? 'Tap any run to see words & streak'
            : 'Tap any score to see turns & time'}
        </Text>
      ) : null}
    </View>
  );

  const renderFooter = () => {
    if (!showPinnedUserRank || !data.user_rank) return null;
    return (
      <View style={styles.pinnedSection} testID="pinned-user-rank">
        <Text style={[styles.pinnedLabel, { color: palette.textMuted }]}>
          {isRushMode ? 'Your Rush Rank Today' : 'Your Rank Today'}
        </Text>
        {renderScoreRow(
          data.user_rank,
          data.user_rank.rank,
          `pinned-${data.user_rank.username}`,
          true,
          null
        )}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.pageBg }]}>
      <SeoHead {...ROUTE_SEO.leaderboard} />

      <View
        style={[
          styles.headerOuter,
          {
            backgroundColor: palette.headerBg,
            borderBottomColor: palette.headerBorder,
            paddingTop: isChristmas ? Math.max(insets.top, 2) : Math.max(insets.top, 12),
          },
        ]}
      >
        <ChristmasLights style={styles.holidayLights} />
        <View style={styles.headerInner}>
          <View style={styles.headerSpacer} />
          <View style={styles.titleBlock}>
            <View style={styles.titleRow}>
              <AppIcon name="trophy" size={21} color={palette.titleText} />
              <Text style={[styles.title, { color: palette.titleText }]}>Leaderboard</Text>
            </View>
            <Text style={[styles.dateSubtitle, { color: palette.textMuted }]}>
              {displayDate || 'Today'} · {isRushMode ? 'Daily Rush Top 10' : 'Top 10'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onRefresh}
            style={[styles.refreshBtn, (loading || refreshing) && { opacity: 0.65 }]}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Refresh leaderboard"
            testID="leaderboard-refresh-btn"
          >
            {showRefreshedText ? (
              <Text style={[styles.refreshedText, { color: palette.accentText }]}>Refreshed!</Text>
            ) : (
              <AppIcon name="refresh" size={20} color={palette.titleText} />
            )}
          </TouchableOpacity>
        </View>

        {/* Daily Word vs Daily Rush switcher */}
        <View
          style={[
            styles.modeSwitcher,
            { backgroundColor: palette.inputBg, borderColor: palette.surfaceBorder },
          ]}
          accessibilityRole="tablist"
        >
          <TouchableOpacity
            style={[
              styles.modeSwitchBtn,
              boardMode === 'daily' && { backgroundColor: palette.accent },
            ]}
            onPress={() => handleSelectMode('daily')}
            accessibilityRole="tab"
            accessibilityState={{ selected: boardMode === 'daily' }}
            testID="leaderboard-tab-daily"
          >
            <AppIcon
              name="calendar"
              size={14}
              color={boardMode === 'daily' ? '#ffffff' : palette.textSecondary}
            />
            <Text
              style={[
                styles.modeSwitchText,
                { color: boardMode === 'daily' ? '#ffffff' : palette.textSecondary },
              ]}
            >
              Daily Word
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeSwitchBtn,
              boardMode === 'rush' && { backgroundColor: palette.accent },
            ]}
            onPress={() => handleSelectMode('rush')}
            accessibilityRole="tab"
            accessibilityState={{ selected: boardMode === 'rush' }}
            testID="leaderboard-tab-rush"
          >
            <AppIcon
              name="zap"
              size={14}
              color={boardMode === 'rush' ? '#ffffff' : palette.textSecondary}
            />
            <Text
              style={[
                styles.modeSwitchText,
                { color: boardMode === 'rush' ? '#ffffff' : palette.textSecondary },
              ]}
            >
              Daily Rush
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator size="large" color={palette.accent} style={styles.loader} />
      ) : fetchError && data.players.length === 0 ? (
        <View style={styles.centerColumn}>
          <View
            style={[
              styles.stateCard,
              { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
            ]}
            testID="leaderboard-error-state"
          >
            <AppIcon name="wifi-off" size={38} color={palette.textMuted} />
            <Text style={[styles.stateTitle, { color: palette.textPrimary }]}>
              Could not load leaderboard
            </Text>
            <Text style={[styles.stateBody, { color: palette.textSecondary }]}>
              Check your connection and try refreshing.
            </Text>
            <TouchableOpacity
              style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
              onPress={onRefresh}
              accessibilityRole="button"
            >
              <Text style={styles.ctaBtnText}>TRY AGAIN</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={data.players}
          renderItem={renderItem}
          extraData={`${boardMode}-${expandedRowKey ?? ''}-${todayWordLength ?? ''}`}
          keyExtractor={(item, index) => `${boardMode}-${item.username}-${index}`}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={renderStatsHeader}
          ListFooterComponent={renderFooter}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={palette.accent}
            />
          }
          ListEmptyComponent={
            <View
              style={[
                styles.stateCard,
                { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
              ]}
            >
              <AppIcon
                name={isRushMode ? 'zap' : 'trophy'}
                size={36}
                color={palette.accent}
              />
              <Text style={[styles.stateTitle, { color: palette.textPrimary }]}>
                {isRushMode ? 'No Rush runs yet today!' : 'No solves yet today!'}
              </Text>
              <Text style={[styles.stateBody, { color: palette.textSecondary }]}>
                {isRushMode
                  ? 'Be the first frog to race the 60-second clock today.'
                  : "Be the first frog to claim the #1 spot on today's board."}
              </Text>
              <TouchableOpacity
                style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
                onPress={() => router.navigate(isRushMode ? ('/rush' as any) : '/')}
                accessibilityRole="button"
              >
                <Text style={styles.ctaBtnText}>
                  {isRushMode ? 'PLAY DAILY RUSH' : "PLAY TODAY'S PUZZLE"}
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerOuter: {
    width: '100%',
    borderBottomWidth: 1,
    paddingBottom: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  holidayLights: {
    marginBottom: 4,
  },
  headerInner: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSpacer: {
    width: 72,
  },
  titleBlock: {
    alignItems: 'center',
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    fontSize: Platform.OS === 'android' ? 20 : 23,
    fontWeight: '900',
  },
  dateSubtitle: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  refreshBtn: {
    width: 72,
    height: 38,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  refreshedText: {
    fontSize: 12,
    fontWeight: '800',
  },
  modeSwitcher: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
    marginTop: 10,
  },
  modeSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  modeSwitchText: {
    fontSize: 13,
    fontWeight: '800',
  },
  listContent: {
    padding: 16,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    paddingBottom: 30,
  },
  rowCard: {
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 9,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankContainer: {
    width: 50,
  },
  podiumRank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rankText: {
    fontSize: 16,
    fontWeight: '800',
  },
  usernameContainer: {
    marginLeft: 8,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  youBadge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  youBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  myText: {
    fontWeight: '900',
  },
  scoreCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wordsPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  wordsPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  scoreText: {
    fontSize: 16,
    fontWeight: '800',
  },
  detailsTray: {
    marginTop: 11,
    paddingTop: 11,
    borderTopWidth: 1,
  },
  detailsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  detailMetric: {
    flex: 1,
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  detailDivider: {
    width: 1,
    height: 24,
  },
  estimatedNote: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 8,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
  },
  statsHeader: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 15,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  tapHint: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginTop: 2,
    letterSpacing: 0.4,
  },
  statDivider: {
    width: 1,
    height: '70%',
  },
  pinnedSection: {
    marginTop: 8,
    paddingTop: 10,
  },
  pinnedLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    textAlign: 'center',
  },
  centerColumn: {
    flex: 1,
    alignItems: 'center',
    padding: 20,
    paddingTop: 40,
  },
  stateCard: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignItems: 'center',
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 12,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 6,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  ctaBtn: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
  },
  ctaBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});

export default LeaderboardScreen;
