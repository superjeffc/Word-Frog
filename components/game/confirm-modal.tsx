import React, { useEffect } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  icon?: AppIconName;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  visible,
  title,
  message,
  icon = 'alert-triangle',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { palette } = useAppTheme();

  useEffect(() => {
    if (
      !visible ||
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onCancel]);

  const iconColor = destructive ? palette.errorColor : palette.warningColor;
  const confirmBg = destructive ? palette.errorColor : palette.accent;

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onCancel}
    >
      <View style={[styles.overlay, { backgroundColor: palette.overlayBg }]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.surfaceBg,
              borderColor: palette.surfaceBorder,
            },
          ]}
        >
          <View style={styles.titleRow}>
            <AppIcon name={icon} size={22} color={iconColor} />
            <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
          </View>

          <Text style={[styles.message, { color: palette.textSecondary }]}>{message}</Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor: palette.cancelBg,
                  borderColor: palette.cancelBorder,
                  borderWidth: 1,
                },
              ]}
              onPress={onCancel}
              accessibilityRole="button"
              testID="confirm-modal-cancel"
            >
              <Text style={[styles.cancelText, { color: palette.cancelText }]}>
                {cancelLabel}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: confirmBg }]}
              onPress={onConfirm}
              accessibilityRole="button"
              testID="confirm-modal-confirm"
            >
              <Text style={styles.confirmText}>{confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 22,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
