import React from 'react';
import {
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { ChristmasLights } from '@/components/christmas-lights';
import { SeoHead } from '@/components/seo-head';
import { AppIcon } from '@/components/ui/app-icon';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { CURRENT_VERSION } from '@/constants/version';
import { useAppTheme, type ThemePreference } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const THEME_OPTIONS: { key: ThemePreference; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

function detectStandaloneOrTwa(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    if (window.matchMedia?.('(display-mode: fullscreen)')?.matches) return true;
    if ((window.navigator as { standalone?: boolean })?.standalone === true) return true;
    if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
      return true;
    }
  } catch {
    // Ignore browser API errors
  }
  return false;
}

export default function AboutScreen() {
  const { palette, preference, isChristmas, setPreference } = useAppTheme();
  const insets = useSafeInsets();
  const isStandaloneApp = React.useMemo(() => detectStandaloneOrTwa(), []);

  const openPayPalLink = () => {
    Linking.openURL('https://paypal.me/superjeffc');
  };
  const openVenmoLink = () => {
    Linking.openURL('https://venmo.com/superjeffc');
  };
  const openPortfolio = () => {
    Linking.openURL('https://superjeffc.com');
  };
  const openPrivacyPolicy = () => {
    Linking.openURL('https://superjeffc.com/privacy');
  };
  const openTerms = () => {
    Linking.openURL('https://superjeffc.com/terms');
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.pageBg }]}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: isChristmas
            ? Math.max(insets.top + 4, 8)
            : Math.max(insets.top + 16, 24),
        },
      ]}
    >
      <SeoHead {...ROUTE_SEO.about} />

      <View style={styles.contentColumn}>
        <ChristmasLights style={styles.holidayLights} />

        {/* Header Section */}
        <View style={styles.headerSection}>
          <Image
            source={require('../../assets/images/froghead.webp')}
            style={styles.mascot}
          />
          <Text style={[styles.title, { color: palette.titleText }]}>Word Frog</Text>
          <Text style={[styles.version, { color: palette.textMuted }]}>
            Version {CURRENT_VERSION}
          </Text>
        </View>

        {/* Appearance / Theme Selector */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <Text style={[styles.label, { color: palette.accentText }]}>Appearance</Text>
          <View style={styles.themeRow} accessibilityRole="radiogroup">
            {THEME_OPTIONS.map((opt) => {
              const active = preference === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.themeOption,
                    {
                      backgroundColor: active ? palette.accent : palette.inputBg,
                      borderColor: active ? palette.accent : palette.surfaceBorder,
                    },
                  ]}
                  onPress={() => setPreference(opt.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: active ? '#ffffff' : palette.textPrimary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Developer Info */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <Text style={[styles.label, { color: palette.accentText }]}>Created by</Text>
          <Text style={[styles.developerName, { color: palette.textPrimary }]}>Jeff Chan</Text>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: palette.accent }]}
            onPress={openPortfolio}
            accessibilityRole="link"
          >
            <Text style={styles.buttonText}>Visit my Website</Text>
          </TouchableOpacity>
        </View>

        {/* Privacy Policy Info */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <Text style={[styles.label, { color: palette.accentText }]}>Privacy Policy</Text>
          <Text style={[styles.description, { color: palette.textSecondary }]}>
            Word Frog does not track you or use third-party analytics. Only your chosen leaderboard
            display name and daily score are sent to show on the public leaderboard; personal
            streaks and stats stay stored locally on your device.
          </Text>
          <View style={styles.legalLinksRow}>
            <TouchableOpacity onPress={openPrivacyPolicy} accessibilityRole="link">
              <Text style={[styles.legalLinkText, { color: palette.accentText }]}>
                Privacy Policy
              </Text>
            </TouchableOpacity>
            <Text style={{ color: palette.textMuted }}>·</Text>
            <TouchableOpacity onPress={openTerms} accessibilityRole="link">
              <Text style={[styles.legalLinkText, { color: palette.accentText }]}>
                Terms of Service
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Donation Section (hidden inside Android TWA / installed standalone PWAs) */}
        {Platform.OS === 'web' && !isStandaloneApp ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
            ]}
          >
            <Text style={[styles.label, { color: palette.accentText }]}>Support the App</Text>
            <Text style={[styles.description, { color: palette.textSecondary }]}>
              If you enjoy playing Word Frog, consider buying me a coffee to keep the updates
              coming!
            </Text>

            <View style={styles.supportButtonsRow}>
              <TouchableOpacity
                style={[styles.supportButton, { backgroundColor: palette.shareBg }]}
                onPress={openPayPalLink}
                accessibilityRole="link"
              >
                <AppIcon name="sparkles" size={16} color="#ffffff" />
                <Text style={styles.buttonText}>PayPal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.supportButton, { backgroundColor: palette.accent }]}
                onPress={openVenmoLink}
                accessibilityRole="link"
              >
                <AppIcon name="sparkles" size={16} color="#ffffff" />
                <Text style={styles.buttonText}>Venmo</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 32,
    alignItems: 'center',
  },
  contentColumn: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignItems: 'center',
  },
  holidayLights: {
    marginBottom: 14,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 22,
  },
  mascot: {
    width: 64,
    height: 64,
    resizeMode: 'contain',
    marginBottom: 8,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  version: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  card: {
    width: '100%',
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginBottom: 10,
    letterSpacing: 1,
  },
  themeRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
  },
  themeOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  themeOptionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  developerName: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 14,
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  primaryButton: {
    paddingVertical: 13,
    paddingHorizontal: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  supportButtonsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 16,
  },
  supportButton: {
    flex: 1,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 12,
  },
  legalLinkText: {
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
