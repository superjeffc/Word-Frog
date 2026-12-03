import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

export type MessageTone = 'neutral' | 'success' | 'error' | 'warning' | 'hint' | 'info' | 'win';

interface StatusMessageProps {
  text: string;
  tone: MessageTone;
}

export function StatusMessage({ text, tone }: StatusMessageProps) {
  const { palette } = useAppTheme();

  if (!text) {
    return <View style={styles.placeholder} />;
  }

  if (tone === 'win') {
    const [headline, ...rest] = text.split('\n\n');
    const subtext = rest.join('\n\n');
    return (
      <View style={styles.winContainer} accessibilityLiveRegion="polite">
        <View style={styles.winHeadlineRow}>
          <AppIcon name="trophy" size={24} color={palette.successColor} />
          <Text style={[styles.winHeadline, { color: palette.successText }]}>{headline}</Text>
        </View>
        {subtext ? (
          <Text style={[styles.winSubtext, { color: palette.successText }]}>{subtext}</Text>
        ) : null}
      </View>
    );
  }

  if (tone === 'neutral') {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Text style={[styles.neutralText, { color: palette.textSecondary }]}>{text}</Text>
      </View>
    );
  }

  const toneConfig: Record<
    Exclude<MessageTone, 'neutral' | 'win'>,
    { icon: AppIconName; color: string; textColor: string }
  > = {
    success: { icon: 'check-circle', color: palette.successColor, textColor: palette.successText },
    error: { icon: 'x-circle', color: palette.errorColor, textColor: palette.errorText },
    warning: { icon: 'alert-triangle', color: palette.warningColor, textColor: palette.warningText },
    hint: { icon: 'lightbulb', color: palette.warningColor, textColor: palette.warningText },
    info: { icon: 'info', color: palette.infoColor, textColor: palette.infoText },
  };

  const config = toneConfig[tone];
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <AppIcon name={config.icon} size={18} color={config.color} />
      <Text style={[styles.toneText, { color: config.textColor }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    minHeight: 26,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginBottom: 12,
    minHeight: 26,
    paddingHorizontal: 12,
  },
  neutralText: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  toneText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  winContainer: {
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 12,
  },
  winHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  winHeadline: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  winSubtext: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 5,
  },
});
