import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { SeoHead } from '@/components/seo-head';
import { AppIcon } from '@/components/ui/app-icon';
import { formatDisplayDate } from '@/constants/game-utils';
import {
  getActivePlayerName,
  getCleanName,
  isSamePlayerIdentity,
} from '@/constants/player-identity';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const API_URL = 'https://wordfrogleaderboard.superjeffc.com';

interface LeaderboardPlayer {
  username: string;
  score: number;
}

interface UserRankInfo {
  rank: number;
  username: string;
  score: number;
}

interface LeaderboardPayload {
  players: LeaderboardPlayer[];
  stats: {
    total_today: number;
    total_all_time: number;
  };
  user_rank?: UserRankInfo | null;
}

const LeaderboardScreen = () => {
  const { palette } = useAppTheme();
  const insets = useSafeInsets();

  const [data, setData] = useState<LeaderboardPayload>({
    players: [],
    stats: { total_today: 0, total_all_time: 0 },
    user_rank: null,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [showRefreshedText, setShowRefreshedText] = useState(false);
  const [displayDate, setDisplayDate] = useState(() =>
    formatDisplayDate(new Date().toLocaleDateString('en-CA'))
  );

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLoadedRef = useRef(false);
  const isMountedRef = useRef(true);

  const fetchLeaderboard = useCallback(async (playerIdentity?: string) => {
    try {
      if (!hasLoadedRef.current) setLoading(true);
      setFetchError(false);

      const localDate = new Date().toLocaleDateString('en-CA');
      setDisplayDate(formatDisplayDate(localDate));

      const usernameQuery = playerIdentity
        ? `&username=${encodeURIComponent(playerIdentity)}`
        : '';
      const endpoint = `/leaderboard?date=${localDate}&v=2${usernameQuery}`;

      const response = await fetch(`${API_URL}${endpoint}`);

      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }

      const json = await response.json();
      if (!isMountedRef.current) return;

      if (json.players) {
        setData({
          players: json.players,
          stats: json.stats || { total_today: 0, total_all_time: 0 },
          user_rank: json.user_rank ?? null,
        });
      } else if (Array.isArray(json)) {
        setData({
          players: json,
          stats: { total_today: 0, total_all_time: 0 },
          user_rank: null,
        });
      }

      hasLoadedRef.current = true;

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
      console.error('Error fetching leaderboard:', error);
      if (isMountedRef.current) {
        setFetchError(true);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getActivePlayerName()
        .then((name) => {
          if (!active) return;
          setSavedName(name);
          fetchLeaderboard(name);
        })
        .catch(() => {
          if (!active) return;
          fetchLeaderboard('');
        });
      return () => {
        active = false;
      };
    }, [fetchLeaderboard])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLeaderboard(savedName);
  }, [fetchLeaderboard, savedName]);

  const formatDisplayName = (rawName: string): string => getCleanName(rawName);

  const getPodiumColor = (rankIndex: number): string | null => {
    if (rankIndex === 0) return palette.gold;
    if (rankIndex === 1) return palette.silver;
    if (rankIndex === 2) return palette.bronze;
    return null;
  };

  const renderItem = ({ item, index }: { item: LeaderboardPlayer; index: number }) => {
    const displayName = formatDisplayName(item.username);
    const isMe = Boolean(savedName && isSamePlayerIdentity(item.username || '', savedName));
    const podiumColor = getPodiumColor(index);

    const displayScore =
      item.score !== undefined && item.score !== null ? item.score.toFixed(2) : '0.00';

    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: isMe ? palette.myRowBg : palette.surfaceBg,
            borderColor: isMe ? palette.myRowBorder : palette.surfaceBorder,
          },
        ]}
      >
        <View style={styles.rankContainer}>
          {podiumColor ? (
            <View style={styles.podiumRank}>
              <AppIcon name="award" size={18} color={podiumColor} />
              <Text style={[styles.rankText, { color: podiumColor, fontSize: 18 }]}>
                {index + 1}
              </Text>
            </View>
          ) : (
            <Text style={[styles.rankText, { color: palette.textMuted }]}>#{index + 1}</Text>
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

        <Text style={[styles.scoreText, { color: palette.accentText }]}>{displayScore}</Text>
      </View>
    );
  };

  const isAlreadyInTopList = Boolean(
    savedName &&
      data.players.some((player) => isSamePlayerIdentity(player.username || '', savedName))
  );

  const showPinnedUserRank = Boolean(
    data.user_rank && !isAlreadyInTopList && savedName && data.user_rank.rank > 10
  );

  const renderStatsHeader = () => (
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
        <Text style={[styles.statLabel, { color: palette.textMuted }]}>Solves Today</Text>
      </View>
      <View style={[styles.statDivider, { backgroundColor: palette.divider }]} />
      <View style={styles.statBox}>
        <Text style={[styles.statNumber, { color: palette.titleText }]}>
          {data.stats?.total_all_time || 0}
        </Text>
        <Text style={[styles.statLabel, { color: palette.textMuted }]}>All Time Solves</Text>
      </View>
    </View>
  );

  const renderFooter = () => {
    if (!showPinnedUserRank || !data.user_rank) return null;
    const displayName = formatDisplayName(data.user_rank.username);
    return (
      <View style={styles.pinnedSection} testID="pinned-user-rank">
        <Text style={[styles.pinnedLabel, { color: palette.textMuted }]}>Your Rank Today</Text>
        <View
          style={[
            styles.row,
            {
              backgroundColor: palette.myRowBg,
              borderColor: palette.myRowBorder,
            },
          ]}
        >
          <View style={styles.rankContainer}>
            <Text style={[styles.rankText, { color: palette.titleText }]}>
              #{data.user_rank.rank}
            </Text>
          </View>
          <View style={styles.usernameContainer}>
            <Text
              style={[styles.username, styles.myText, { color: palette.titleText }]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            <View style={[styles.youBadge, { backgroundColor: palette.youBadgeBg }]}>
              <Text style={[styles.youBadgeText, { color: palette.youBadgeText }]}>YOU</Text>
            </View>
          </View>
          <Text style={[styles.scoreText, { color: palette.accentText }]}>
            {data.user_rank.score.toFixed(2)}
          </Text>
        </View>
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
            paddingTop: Math.max(insets.top, 12),
          },
        ]}
      >
        <View style={styles.headerInner}>
          <View style={styles.headerSpacer} />
          <View style={styles.titleBlock}>
            <View style={styles.titleRow}>
              <AppIcon name="trophy" size={21} color={palette.titleText} />
              <Text style={[styles.title, { color: palette.titleText }]}>Leaderboard</Text>
            </View>
            <Text style={[styles.dateSubtitle, { color: palette.textMuted }]}>
              {displayDate} · Top 10
            </Text>
          </View>
          <TouchableOpacity
            onPress={onRefresh}
            style={[styles.refreshBtn, (loading || refreshing) && { opacity: 0.5 }]}
            disabled={loading || refreshing}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Refresh leaderboard"
          >
            {showRefreshedText ? (
              <Text style={[styles.refreshedText, { color: palette.accentText }]}>Refreshed!</Text>
            ) : (
              <AppIcon name="refresh" size={20} color={palette.titleText} />
            )}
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
          keyExtractor={(item, index) => `${item.username}-${index}`}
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
              <AppIcon name="trophy" size={36} color={palette.accent} />
              <Text style={[styles.stateTitle, { color: palette.textPrimary }]}>
                No solves yet today!
              </Text>
              <Text style={[styles.stateBody, { color: palette.textSecondary }]}>
                Be the first frog to claim the #1 spot on today&apos;s board.
              </Text>
              <TouchableOpacity
                style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
                onPress={() => router.navigate('/')}
                accessibilityRole="button"
              >
                <Text style={styles.ctaBtnText}>PLAY TODAY&apos;S PUZZLE</Text>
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
    paddingBottom: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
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
  listContent: {
    padding: 16,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    paddingBottom: 30,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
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
  rankContainer: {
    width: 52,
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
  scoreText: {
    fontSize: 16,
    fontWeight: '800',
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
  },
  statsHeader: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 15,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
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
