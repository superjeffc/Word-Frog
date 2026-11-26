import { SeoHead } from '@/components/seo-head';
import { AppIcon } from '@/components/ui/app-icon';
import { ROUTE_SEO } from '@/constants/seo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';

const API_URL = "https://wordfrogleaderboard.superjeffc.com";

const LeaderboardScreen = () => {
  const [data, setData] = useState({ players: [], stats: { total_today: 0, total_all_time: 0 } });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [showRefreshedText, setShowRefreshedText] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const fetchLeaderboard = useCallback(async () => {
    try {
      if (data.players.length === 0) setLoading(true);

      const localDate = new Date().toLocaleDateString('en-CA');
      const endpoint = `/leaderboard?date=${localDate}&v=2`;

      const response = await fetch(`${API_URL}${endpoint}`);

      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }

      const json = await response.json();

      if (json.players) {
        setData(json);
      } else {
        setData({ players: json, stats: { total_today: 0, total_all_time: 0 } });
      }

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      setShowRefreshedText(true);
      timeoutRef.current = setTimeout(() => {
        setShowRefreshedText(false);
      }, 1500) as unknown as NodeJS.Timeout;

    } catch (error) {
      console.error("Error fetching leaderboard:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data.players.length]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const getCleanName = (rawName: string): string => {
    if (!rawName) return '';
    let name = rawName.trim();
    if (name.includes('#')) {
      name = name.split('#')[0].trim();
    } else if (name.length > 6 && /^[A-Z0-9]{6}$/.test(name.slice(-6))) {
      name = name.slice(0, -6).trim();
    }
    return name;
  };

  const getItemTag = (rawName: string): string => {
    if (!rawName) return '';
    if (rawName.includes('#')) {
      return rawName.split('#')[1].trim();
    }
    if (rawName.length > 6 && /^[A-Z0-9]{6}$/.test(rawName.slice(-6))) {
      return rawName.slice(-6).trim();
    }
    return '';
  };

  const loadStoredName = async () => {
    try {
      const name = await AsyncStorage.getItem('last_frog_name');
      if (name) setSavedName(name);
    } catch (e) {
      console.error("Failed to load name", e);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadStoredName();
      fetchLeaderboard();
    }, [fetchLeaderboard])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const formatDisplayName = (rawName: string): string => {
    return getCleanName(rawName);
  };

  const renderItem = ({ item, index }: { item: any; index: number }) => {
    const displayName = formatDisplayName(item.username);
    const myCleanName = formatDisplayName(savedName);

    const itemTag = getItemTag(item.username || '');
    const savedTag = getItemTag(savedName || '');

    let isMe = false;
    if (savedName) {
      if (itemTag && savedTag) {
        isMe = itemTag.toUpperCase() === savedTag.toUpperCase();
      } else {
        isMe = Boolean(item.username && item.username.toUpperCase() === savedName.toUpperCase()) ||
          (displayName.toLowerCase() === myCleanName.toLowerCase() && displayName.length > 0 && !itemTag && !savedTag);
      }
    }

    const displayScore = (item.score !== undefined && item.score !== null)
      ? item.score.toFixed(4)
      : "0.0000";

    return (
      <View style={[styles.row, isMe && styles.myRow]}>
        <View style={styles.rankContainer}>
          <Text style={[styles.rankText, index < 3 && styles.topThree]}>
            {index + 1}
          </Text>
        </View>

        <View style={styles.usernameContainer}>
          <Text style={[styles.username, isMe && styles.myText]} numberOfLines={1}>
            {displayName}
          </Text>
          {isMe ? (
            <View style={styles.youBadge}>
              <Text style={styles.youBadgeText}>YOU</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.scoreText}>
          {displayScore}
        </Text>
      </View>
    );
  };

  const renderStatsHeader = () => {
    return (
      <View style={styles.statsHeader}>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{data.stats?.total_today || 0}</Text>
          <Text style={styles.statLabel}>Solves Today</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{data.stats?.total_all_time || 0}</Text>
          <Text style={styles.statLabel}>All Time Solves</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SeoHead {...ROUTE_SEO.leaderboard} />
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <AppIcon name="trophy" size={22} color="#166534" />
          <Text style={styles.title}>Leaderboard</Text>
        </View>
        <TouchableOpacity
          onPress={onRefresh}
          style={[styles.refreshBtn, (loading || refreshing) && { opacity: 0.5 }]}
          disabled={loading || refreshing}
          activeOpacity={0.6}
          accessibilityLabel="Refresh leaderboard"
        >
          {showRefreshedText ? (
            <Text style={styles.refreshedText}>Refreshed!</Text>
          ) : (
            <AppIcon name="refresh" size={20} color="#166534" />
          )}
        </TouchableOpacity>
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator size="large" color="#2d5a27" style={styles.loader} />
      ) : (
        <FlatList
          data={data.players}
          renderItem={renderItem}
          keyExtractor={(item, index) => index.toString()}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={renderStatsHeader}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2d5a27" />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No data yet!</Text>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0fdf4' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    paddingHorizontal: 20,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#d1fae5',
    position: 'relative',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: { fontSize: Platform.OS === 'android' ? 20 : 24, fontWeight: '900', color: '#166534' },
  refreshBtn: {
    position: 'absolute',
    right: 20,
    top: Platform.OS === 'ios' ? 16 : 14,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 40,
    height: 40,
  },
  refreshIcon: {
    fontSize: 26,
    color: '#166534',
    fontWeight: 'bold',
  },
  refreshedText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: 'bold',
  },
  listContent: { padding: 15 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', padding: 15, borderRadius: 12, marginBottom: 10, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2 },
  myRow: { backgroundColor: '#dcfce7', borderColor: '#22c55e', borderWidth: 1 },
  rankContainer: { width: 50 },
  rankText: { fontSize: 18, fontWeight: 'bold', color: '#6b7280' },
  topThree: { color: '#166534', fontSize: 22 },
  usernameContainer: {
    marginLeft: 15,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  username: { fontSize: 17, color: '#374151', fontWeight: '500', flexShrink: 1 },
  youBadge: {
    backgroundColor: '#bbf7d0',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  youBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
    letterSpacing: 0.6,
  },
  usernameTag: {
    fontSize: 13,
    color: '#9ca3af',
    fontWeight: 'normal',
  },
  myText: { fontWeight: '900', color: '#166534' },
  scoreText: { fontSize: 16, fontWeight: 'bold', color: '#2d5a27' },
  loader: { flex: 1, justifyContent: 'center' },
  emptyText: { textAlign: 'center', marginTop: 40, fontSize: 16, color: '#9ca3af' },

  statsHeader: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 15,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#d1fae5',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statBox: { alignItems: 'center', flex: 1 },
  statNumber: { fontSize: 22, fontWeight: '900', color: '#166534' },
  statLabel: { fontSize: 10, fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase' },
  statDivider: { width: 1, height: '70%', backgroundColor: '#d1fae5' },
});

export default LeaderboardScreen;