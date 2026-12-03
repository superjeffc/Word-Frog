import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

function runHaptic(fn: () => Promise<void>) {
  if (Platform.OS === 'web') return;
  try {
    fn().catch(() => {});
  } catch {
    // Ignore unsupported platform/test environment errors
  }
}

export function hapticKeyPress() {
  runHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

export function hapticHop() {
  runHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
}

export function hapticError() {
  runHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}

export function hapticWin() {
  runHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}
