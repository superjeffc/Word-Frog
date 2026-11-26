import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';

export type MessageTone = 'neutral' | 'success' | 'error' | 'warning' | 'hint' | 'info' | 'win';

interface StatusMessageProps {
  text: string;
  tone: MessageTone;
}

const TONE_CONFIG: Record<
  Exclude<MessageTone, 'neutral' | 'win'>,
  { icon: AppIconName; color: string; textColor: string }
> = {
  success: { icon: 'check-circle', color: '#2e7d32', textColor: '#2e7d32' },
  error: { icon: 'x-circle', color: '#c62828', textColor: '#b71c1c' },
  warning: { icon: 'alert-triangle', color: '#d97706', textColor: '#92400e' },
  hint: { icon: 'lightbulb', color: '#d97706', textColor: '#92400e' },
  info: { icon: 'info', color: '#1565c0', textColor: '#1565c0' },
};

export function StatusMessage({ text, tone }: StatusMessageProps) {
  if (!text) {
    return <View style={styles.placeholder} />;
  }

  if (tone === 'win') {
    const [headline, ...rest] = text.split('\n\n');
    const subtext = rest.join('\n\n');
    return (
      <View style={styles.winContainer}>
        <View style={styles.winHeadlineRow}>
          <AppIcon name="trophy" size={24} color="#2e7d32" />
          <Text style={styles.winHeadline}>{headline}</Text>
        </View>
        {subtext ? <Text style={styles.winSubtext}>{subtext}</Text> : null}
      </View>
    );
  }

  if (tone === 'neutral') {
    return (
      <View style={styles.row}>
        <Text style={styles.neutralText}>{text}</Text>
      </View>
    );
  }

  const config = TONE_CONFIG[tone];
  return (
    <View style={styles.row}>
      <AppIcon name={config.icon} size={18} color={config.color} />
      <Text style={[styles.toneText, { color: config.textColor }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    minHeight: 25,
    marginBottom: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginBottom: 15,
    minHeight: 25,
    paddingHorizontal: 12,
  },
  neutralText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#444',
    textAlign: 'center',
  },
  toneText: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  winContainer: {
    alignItems: 'center',
    marginBottom: 15,
    paddingHorizontal: 12,
  },
  winHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  winHeadline: {
    color: '#2e7d32',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  winSubtext: {
    color: '#2e7d32',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
  },
});
