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
  | 'refresh';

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
};

export function AppIcon({ name, size = 18, color = '#2e7d32', style }: AppIconProps) {
  return <Ionicons name={IONICON_MAP[name]} size={size} color={color} style={style} />;
}
