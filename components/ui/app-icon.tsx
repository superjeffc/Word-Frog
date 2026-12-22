import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { type StyleProp, type TextStyle } from 'react-native';

export type AppIconName =
  | 'lightbulb'
  | 'book-open'
  | 'trophy'
  | 'alert-triangle'
  | 'check-circle'
  | 'x-circle'
  | 'info'
  | 'plus-circle'
  | 'refresh'
  | 'calendar'
  | 'sparkles'
  | 'help-circle'
  | 'bar-chart'
  | 'sun'
  | 'moon'
  | 'skip-forward'
  | 'user'
  | 'share'
  | 'copy'
  | 'flame'
  | 'clock'
  | 'wifi-off'
  | 'award'
  | 'x'
  | 'chevron-down'
  | 'chevron-up'
  | 'external-link'
  | 'zap'
  | 'play';

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}

const IONICON_MAP: Record<AppIconName, React.ComponentProps<typeof Ionicons>['name']> = {
  lightbulb: 'bulb-outline',
  'book-open': 'book-outline',
  trophy: 'trophy-outline',
  'alert-triangle': 'warning-outline',
  'check-circle': 'checkmark-circle-outline',
  'x-circle': 'close-circle-outline',
  info: 'information-circle-outline',
  'plus-circle': 'add-circle-outline',
  refresh: 'refresh',
  calendar: 'calendar-outline',
  sparkles: 'sparkles-outline',
  'help-circle': 'help-circle-outline',
  'bar-chart': 'bar-chart-outline',
  sun: 'sunny-outline',
  moon: 'moon-outline',
  'skip-forward': 'play-skip-forward-outline',
  user: 'person-circle-outline',
  share: 'share-social-outline',
  copy: 'copy-outline',
  flame: 'flame-outline',
  clock: 'time-outline',
  'wifi-off': 'cloud-offline-outline',
  award: 'medal-outline',
  x: 'close',
  'chevron-down': 'chevron-down',
  'chevron-up': 'chevron-up',
  'external-link': 'open-outline',
  zap: 'flash-outline',
  play: 'play-outline',
};

export function AppIcon({ name, size = 18, color = '#2e7d32', style }: AppIconProps) {
  return <Ionicons name={IONICON_MAP[name]} size={size} color={color} style={style} />;
}
