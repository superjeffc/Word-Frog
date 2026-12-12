import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { ChristmasLights } from '@/components/christmas-lights';
import { AppIcon } from '@/components/ui/app-icon';
import { getCleanName } from '@/constants/player-identity';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';

interface GameHeaderProps {
  savedName: string;
  onOpenRules: () => void;
  onOpenStats?: () => void;
  onSetupName: () => void;
  onChangeName: () => void;
  streakCount?: number;
}

export function GameHeader({
  savedName,
  onOpenRules,
  onOpenStats,
  onSetupName,
  onChangeName,
  streakCount,
}: GameHeaderProps) {
  const { palette, scheme, isChristmas, toggleTheme } = useAppTheme();
  const cleanName = savedName ? getCleanName(savedName) : '';

  return (
    <View style={[styles.outer, isChristmas && styles.outerHoliday]}>
      <ChristmasLights style={styles.holidayLights} />
      <View style={styles.bar}>
        {/* Left utility buttons */}
        <View style={styles.leftActions}>
          <TouchableOpacity
            onPress={onOpenRules}
            style={[
              styles.iconBtn,
              { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
            ]}
            accessibilityRole="button"
            accessibilityLabel="How to play"
            testID="header-rules-btn"
          >
            <AppIcon name="help-circle" size={18} color={palette.accent} />
          </TouchableOpacity>

          {onOpenStats ? (
            <TouchableOpacity
              onPress={onOpenStats}
              style={[
                styles.iconBtn,
                streakCount && streakCount > 0 ? styles.streakBtn : null,
                { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Your statistics"
              testID="header-stats-btn"
            >
              <AppIcon name="bar-chart" size={18} color={palette.accent} />
              {streakCount && streakCount > 0 ? (
                <View style={styles.streakBadge}>
                  <AppIcon name="flame" size={13} color={palette.warningColor} />
                  <Text style={[styles.streakBadgeText, { color: palette.textPrimary }]}>
                    {streakCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={toggleTheme}
            style={[
              styles.iconBtn,
              { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
            ]}
            accessibilityRole="button"
            accessibilityLabel={scheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            testID="header-theme-btn"
          >
            <AppIcon
              name={scheme === 'dark' ? 'sun' : 'moon'}
              size={17}
              color={palette.accent}
            />
          </TouchableOpacity>
        </View>

        {/* Right player identity pill */}
        <View
          style={[
            styles.playerPill,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          {savedName ? (
            <>
              <Text
                style={[styles.welcomeText, { color: palette.accentText }]}
                numberOfLines={1}
              >
                Hello, {cleanName}
              </Text>
              <TouchableOpacity
                onPress={onChangeName}
                style={styles.actionHitArea}
                accessibilityRole="button"
                accessibilityLabel="Change player name"
              >
                <Text style={[styles.notYouText, { color: palette.errorText }]}>Not you?</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={[styles.welcomeText, { color: palette.textMuted }]}>No name set</Text>
              <TouchableOpacity
                onPress={onSetupName}
                style={styles.actionHitArea}
                accessibilityRole="button"
                accessibilityLabel="Setup player name"
              >
                <Text style={[styles.setupNameText, { color: palette.accent }]}>Setup Name</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 4,
  },
  outerHoliday: {
    paddingTop: 2,
  },
  holidayLights: {
    marginBottom: 2,
  },
  bar: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    minWidth: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    flexDirection: 'row',
    gap: 5,
  },
  streakBtn: {
    paddingHorizontal: 10,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  streakBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  playerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: '58%',
  },
  welcomeText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  actionHitArea: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  notYouText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  setupNameText: {
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
