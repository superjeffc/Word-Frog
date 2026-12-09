import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useAppTheme } from '@/hooks/theme-context';

interface NameModalProps {
  visible: boolean;
  initialName: string;
  description: string;
  onCancel: () => void;
  onSave: (name: string) => Promise<string | null>;
}

function NameModalForm({
  initialName,
  description,
  onCancel,
  onSave,
}: Omit<NameModalProps, 'visible'>) {
  const { palette } = useAppTheme();
  const [value, setValue] = useState(initialName);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (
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
  }, [onCancel]);

  const handleSave = async () => {
    setErrorText(null);
    const err = await onSave(value);
    if (err) {
      setErrorText(err);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.overlay, { backgroundColor: palette.overlayBg }]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
        ]}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: palette.titleText }]}>Set Your Name</Text>
          <Image
            source={require('../../assets/images/froghead.webp')}
            style={styles.frogIcon}
          />
        </View>

        <Text style={[styles.description, { color: palette.textSecondary }]}>
          {description}
        </Text>

        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: palette.inputBg,
              borderColor: errorText ? palette.errorBorder : palette.inputBorder,
              color: palette.inputText,
            },
          ]}
          placeholder="Enter Name (max 12 chars)"
          placeholderTextColor={palette.inputPlaceholder}
          value={value}
          onChangeText={(val) => {
            setValue(val.replace(/#/g, ''));
            if (errorText) setErrorText(null);
          }}
          maxLength={12}
          autoFocus={true}
          onSubmitEditing={handleSave}
          accessibilityLabel="Player name"
        />

        {errorText ? (
          <Text
            style={[styles.errorText, { color: palette.errorText }]}
            testID="name-modal-error"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {errorText}
          </Text>
        ) : null}

        <View style={styles.buttonsRow}>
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
          >
            <Text style={[styles.cancelText, { color: palette.cancelText }]}>CANCEL</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: palette.accent }]}
            onPress={handleSave}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>SAVE</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function NameModal({
  visible,
  initialName,
  description,
  onCancel,
  onSave,
}: NameModalProps) {
  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onCancel}
    >
      {visible ? (
        <NameModalForm
          key={initialName}
          initialName={initialName}
          description={description}
          onCancel={onCancel}
          onSave={onSave}
        />
      ) : null}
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
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: Platform.OS === 'android' ? 20 : 23,
    fontWeight: '800',
  },
  frogIcon: {
    width: 34,
    height: 34,
    resizeMode: 'contain',
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  input: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 14,
    fontSize: 17,
    textAlign: 'center',
    fontWeight: '700',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  buttonsRow: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 18,
    gap: 10,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontWeight: '700',
    fontSize: 14,
  },
  saveText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
});
