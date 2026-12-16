import React from 'react';
import {
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

export const YUT_APP_URL = 'https://yut.superjeffc.com';
export const CAT_CREW_APP_URL = 'https://catcrew.superjeffc.com';

export interface PromoGame {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  icon: ImageSourcePropType;
  iconPadding: number;
  iconBgLight: string;
  iconBgDark: string;
  iconBorderLight: string;
  testID: string;
  accessibilityLabel: string;
}

export const PROMO_GAMES: PromoGame[] = [
  {
    id: 'yut',
    name: 'Yut',
    subtitle: 'Korean board game',
    url: YUT_APP_URL,
    icon: require('../../assets/images/yut-icon.webp'),
    iconPadding: 2,
    iconBgLight: '#eaf7fc',
    iconBgDark: '#e6f4fa',
    iconBorderLight: '#bae6fd',
    testID: 'yut-promo-link',
    accessibilityLabel: 'Play Yut, a Korean board game by Jeff. Opens yut.superjeffc.com',
  },
  {
    id: 'cat-crew',
    name: 'Cat Crew',
    subtitle: 'Co-op cat platformer',
    url: CAT_CREW_APP_URL,
    icon: require('../../assets/images/cat-crew-icon.png'),
    iconPadding: 1,
    iconBgLight: '#fff7e6',
    iconBgDark: '#fff7e6',
    iconBorderLight: '#fed7aa',
    testID: 'cat-crew-promo-link',
    accessibilityLabel:
      'Play Cat Crew, a co-op cat platformer by Jeff. Opens catcrew.superjeffc.com',
  },
];

interface MoreGamesPromoProps {
  onOpenError?: (gameName: string) => void;
}

export function MoreGamesPromo({ onOpenError }: MoreGamesPromoProps) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const isStacked = width > 0 && width < 340;

  const handleOpenGame = (game: PromoGame) => {
    Linking.openURL(game.url).catch(() => {
      onOpenError?.(game.name);
    });
  };

  return (
    <View style={styles.container} testID="more-games-promo">
      <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>More games by Jeff</Text>

      <View style={[styles.grid, isStacked && styles.gridStacked]}>
        {PROMO_GAMES.map((game) => (
          <TouchableOpacity
            key={game.id}
            style={[
              styles.card,
              !isStacked && styles.cardHalf,
              {
                backgroundColor: palette.surfaceBg,
                borderColor: palette.surfaceBorder,
              },
            ]}
            onPress={() => handleOpenGame(game)}
            activeOpacity={0.8}
            accessibilityRole="link"
            accessibilityLabel={game.accessibilityLabel}
            testID={game.testID}
          >
            <View
              style={[
                styles.iconWrap,
                {
                  padding: game.iconPadding,
                  backgroundColor:
                    palette.scheme === 'dark' ? game.iconBgDark : game.iconBgLight,
                  borderColor:
                    palette.scheme === 'dark' ? palette.surfaceBorder : game.iconBorderLight,
                },
              ]}
            >
              <Image source={game.icon} style={styles.icon} accessible={false} />
            </View>

            <View style={styles.textColumn}>
              <View style={styles.titleRow}>
                <Text
                  style={[styles.title, { color: palette.textPrimary }]}
                  numberOfLines={1}
                >
                  {game.name}
                </Text>
                <AppIcon name="external-link" size={13} color={palette.accent} />
              </View>
              <Text
                style={[styles.subtitle, { color: palette.textSecondary }]}
                numberOfLines={2}
              >
                {game.subtitle}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginTop: 2,
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 6,
  },
  grid: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  gridStacked: {
    flexDirection: 'column',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHalf: {
    flex: 1,
    minWidth: 0,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  icon: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 15,
    marginTop: 1,
  },
});
