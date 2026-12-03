/**
 * Word Frog color tokens and semantic palettes for light and dark themes.
 */

import { Platform } from 'react-native';

const tintColorLight = '#2e7d32';
const tintColorDark = '#66bb6a';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#f1f8e9',
    tint: tintColorLight,
    icon: '#558b2f',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#ECFDF5',
    background: '#0d1a11',
    tint: tintColorDark,
    icon: '#86efac',
    tabIconDefault: '#94a3b8',
    tabIconSelected: tintColorDark,
  },
};

export interface AppPalette {
  scheme: 'light' | 'dark';
  pageBg: string;
  surfaceBg: string;
  surfaceBorder: string;
  surfaceElevatedBg: string;
  headerBg: string;
  headerBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  titleText: string;
  accent: string;
  accentPressed: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  accentText: string;
  onAccent: string;
  // Tiles
  tileBg: string;
  tileBorder: string;
  revealedBg: string;
  revealedBorder: string;
  revealedText: string;
  hintBg: string;
  hintBorder: string;
  hintText: string;
  guessBg: string;
  guessBorder: string;
  guessText: string;
  cursorBg: string;
  cursorBorder: string;
  // Keyboard
  keyBg: string;
  keyBorder: string;
  keyText: string;
  keySpecialBg: string;
  keySpecialText: string;
  keySubmitBg: string;
  keySubmitText: string;
  // Inputs
  inputBg: string;
  inputBorder: string;
  inputText: string;
  inputPlaceholder: string;
  // Semantic tones
  successColor: string;
  successText: string;
  errorColor: string;
  errorText: string;
  errorBg: string;
  errorBorder: string;
  warningColor: string;
  warningText: string;
  warningBg: string;
  warningBorder: string;
  infoColor: string;
  infoText: string;
  infoBg: string;
  infoBorder: string;
  // Actions / Cards
  shareBg: string;
  shareText: string;
  cancelBg: string;
  cancelBorder: string;
  cancelText: string;
  overlayBg: string;
  divider: string;
  chipBg: string;
  chipBorder: string;
  chipText: string;
  // Tab bar
  tabBarBg: string;
  tabBarBorder: string;
  tabInactive: string;
  // Leaderboard
  myRowBg: string;
  myRowBorder: string;
  youBadgeBg: string;
  youBadgeText: string;
  gold: string;
  silver: string;
  bronze: string;
}

export const Palettes: Record<'light' | 'dark', AppPalette> = {
  light: {
    scheme: 'light',
    pageBg: '#f1f8e9',
    surfaceBg: '#ffffff',
    surfaceBorder: '#c8e6c9',
    surfaceElevatedBg: '#f8fafc',
    headerBg: '#ffffff',
    headerBorder: '#d1fae5',
    textPrimary: '#1f2937',
    textSecondary: '#4b5563',
    textMuted: '#6b7280',
    titleText: '#2e7d32',
    accent: '#2e7d32',
    accentPressed: '#1b5e20',
    accentSoftBg: '#e8f5e9',
    accentSoftBorder: '#81c784',
    accentText: '#2e7d32',
    onAccent: '#ffffff',
    tileBg: '#ffffff',
    tileBorder: '#c8e6c9',
    revealedBg: '#4caf50',
    revealedBorder: '#1b5e20',
    revealedText: '#ffffff',
    hintBg: '#fffbeb',
    hintBorder: '#f59e0b',
    hintText: '#d97706',
    guessBg: '#e0f2fe',
    guessBorder: '#0284c7',
    guessText: '#0369a1',
    cursorBg: '#f1f8e9',
    cursorBorder: '#2e7d32',
    keyBg: '#ffffff',
    keyBorder: '#d9e7d8',
    keyText: '#1f2937',
    keySpecialBg: '#e2e8f0',
    keySpecialText: '#334155',
    keySubmitBg: '#2e7d32',
    keySubmitText: '#ffffff',
    inputBg: '#f9fafb',
    inputBorder: '#a5d6a7',
    inputText: '#1f2937',
    inputPlaceholder: '#9ca3af',
    successColor: '#2e7d32',
    successText: '#2e7d32',
    errorColor: '#c62828',
    errorText: '#b71c1c',
    errorBg: '#ffebee',
    errorBorder: '#ef9a9a',
    warningColor: '#d97706',
    warningText: '#92400e',
    warningBg: '#fffbeb',
    warningBorder: '#fcd34d',
    infoColor: '#1565c0',
    infoText: '#1565c0',
    infoBg: '#eff6ff',
    infoBorder: '#93c5fd',
    shareBg: '#f59e0b',
    shareText: '#ffffff',
    cancelBg: '#eceff1',
    cancelBorder: '#cfd8dc',
    cancelText: '#37474f',
    overlayBg: 'rgba(15, 23, 42, 0.55)',
    divider: '#e5e7eb',
    chipBg: '#ffffff',
    chipBorder: '#c8e6c9',
    chipText: '#374151',
    tabBarBg: '#ffffff',
    tabBarBorder: '#d1fae5',
    tabInactive: '#6b7280',
    myRowBg: '#dcfce7',
    myRowBorder: '#22c55e',
    youBadgeBg: '#bbf7d0',
    youBadgeText: '#166534',
    gold: '#d97706',
    silver: '#64748b',
    bronze: '#b45309',
  },
  dark: {
    scheme: 'dark',
    pageBg: '#0d1a11',
    surfaceBg: '#15261b',
    surfaceBorder: '#264530',
    surfaceElevatedBg: '#1b3123',
    headerBg: '#122117',
    headerBorder: '#23402d',
    textPrimary: '#ecfdf5',
    textSecondary: '#a7c4b2',
    textMuted: '#7a9b86',
    titleText: '#66bb6a',
    accent: '#4caf50',
    accentPressed: '#388e3c',
    accentSoftBg: '#1a3524',
    accentSoftBorder: '#2e6b40',
    accentText: '#81c784',
    onAccent: '#07130a',
    tileBg: '#15261b',
    tileBorder: '#2a4a34',
    revealedBg: '#2e7d32',
    revealedBorder: '#66bb6a',
    revealedText: '#ffffff',
    hintBg: '#2d2310',
    hintBorder: '#f59e0b',
    hintText: '#fbbf24',
    guessBg: '#0f293a',
    guessBorder: '#38bdf8',
    guessText: '#7dd3fc',
    cursorBg: '#193222',
    cursorBorder: '#66bb6a',
    keyBg: '#1d3325',
    keyBorder: '#2e4e3a',
    keyText: '#ecfdf5',
    keySpecialBg: '#284031',
    keySpecialText: '#d1fae5',
    keySubmitBg: '#388e3c',
    keySubmitText: '#ffffff',
    inputBg: '#102016',
    inputBorder: '#2e593c',
    inputText: '#ecfdf5',
    inputPlaceholder: '#6d8b78',
    successColor: '#66bb6a',
    successText: '#86efac',
    errorColor: '#f87171',
    errorText: '#fca5a5',
    errorBg: '#331518',
    errorBorder: '#7f1d1d',
    warningColor: '#fbbf24',
    warningText: '#fcd34d',
    warningBg: '#2e220d',
    warningBorder: '#78350f',
    infoColor: '#60a5fa',
    infoText: '#93c5fd',
    infoBg: '#13253c',
    infoBorder: '#1e40af',
    shareBg: '#d97706',
    shareText: '#ffffff',
    cancelBg: '#1f3326',
    cancelBorder: '#31503c',
    cancelText: '#d1fae5',
    overlayBg: 'rgba(0, 0, 0, 0.72)',
    divider: '#233c2c',
    chipBg: '#193022',
    chipBorder: '#2a4d37',
    chipText: '#d1fae5',
    tabBarBg: '#101f15',
    tabBarBorder: '#1f3b28',
    tabInactive: '#7a9b86',
    myRowBg: '#193b25',
    myRowBorder: '#4ade80',
    youBadgeBg: '#22543d',
    youBadgeText: '#bbf7d0',
    gold: '#fbbf24',
    silver: '#cbd5e1',
    bronze: '#fb923c',
  },
};

export const MAX_CONTENT_WIDTH = 520;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
