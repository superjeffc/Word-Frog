import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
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

import {
  MAX_WORD_REQUEST_NOTE_LENGTH,
  submitWordRequest,
  type WordRequestMode,
  type WordRequestResult,
} from '@/constants/dictionary-api';

type WordRequestCompletedResult = Extract<
  WordRequestResult,
  { status: 'submitted' | 'already_requested' | 'already_in_dictionary' }
>;

interface WordRequestModalProps {
  visible: boolean;
  word: string;
  mode: WordRequestMode;
  onClose: () => void;
  onCompleted: (result: WordRequestCompletedResult) => void;
}

interface WordRequestFormProps {
  word: string;
  mode: WordRequestMode;
  onClose: () => void;
  onCompleted: (result: WordRequestCompletedResult) => void;
  onSubmittingChange: (submitting: boolean) => void;
}

function WordRequestForm({
  word,
  mode,
  onClose,
  onCompleted,
  onSubmittingChange,
}: WordRequestFormProps) {
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (isSubmitting || !word) return;

    setIsSubmitting(true);
    onSubmittingChange(true);
    setErrorText(null);

    try {
      const result = await submitWordRequest({
        word,
        note,
        mode,
      });

      if (
        result.status === 'submitted' ||
        result.status === 'already_requested' ||
        result.status === 'already_in_dictionary'
      ) {
        onCompleted(result);
        return;
      }

      setErrorText(result.message);
    } finally {
      setIsSubmitting(false);
      onSubmittingChange(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.modalOverlay}
    >
      <View style={styles.modalContent}>
        <View style={styles.titleRow}>
          <Text style={styles.modalTitle}>Request Word</Text>
          <Image
            source={require('../assets/images/froghead.webp')}
            style={styles.frogIcon}
          />
        </View>

        <View style={styles.wordBadge}>
          <Text style={styles.wordBadgeText} testID="word-request-target">
            {word}
          </Text>
        </View>

        <Text style={styles.description}>
          Think this is a valid English word? Submit it for review to add it to the Word Frog dictionary.
        </Text>

        <View style={styles.noteSection}>
          <Text style={styles.noteLabel}>Optional note or definition</Text>
          <TextInput
            testID="word-request-note-input"
            style={styles.noteInput}
            placeholder="e.g., plural form, common slang, or quick definition"
            placeholderTextColor="#999"
            value={note}
            onChangeText={setNote}
            maxLength={MAX_WORD_REQUEST_NOTE_LENGTH}
            multiline={true}
            numberOfLines={3}
            editable={!isSubmitting}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>
            {note.length}/{MAX_WORD_REQUEST_NOTE_LENGTH}
          </Text>
        </View>

        {errorText ? (
          <View style={styles.errorBox} testID="word-request-error">
            <Text style={styles.errorText}>{errorText}</Text>
          </View>
        ) : null}

        <View style={styles.buttonsRow}>
          <TouchableOpacity
            testID="word-request-cancel-btn"
            style={[styles.btn, styles.cancelBtn, isSubmitting && styles.disabledBtn]}
            onPress={handleClose}
            disabled={isSubmitting}
          >
            <Text style={styles.cancelBtnText}>CANCEL</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="word-request-submit-btn"
            style={[styles.btn, styles.submitBtn, isSubmitting && styles.disabledBtn]}
            onPress={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.submitBtnText}>SUBMIT</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function WordRequestModal({
  visible,
  word,
  mode,
  onClose,
  onCompleted,
}: WordRequestModalProps) {
  const submittingRef = useRef(false);

  const handleRequestClose = () => {
    if (submittingRef.current) return;
    onClose();
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={handleRequestClose}
    >
      {visible ? (
        <WordRequestForm
          key={word}
          word={word}
          mode={mode}
          onClose={onClose}
          onCompleted={onCompleted}
          onSubmittingChange={(submitting) => {
            submittingRef.current = submitting;
          }}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: Platform.OS === 'android' ? 20 : 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  frogIcon: {
    width: 34,
    height: 34,
    marginLeft: 8,
    resizeMode: 'contain',
  },
  wordBadge: {
    backgroundColor: '#e8f5e9',
    borderColor: '#81c784',
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  wordBadgeText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1b5e20',
    letterSpacing: 3,
  },
  description: {
    fontSize: 14,
    color: '#555',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  noteSection: {
    width: '100%',
    marginBottom: 12,
  },
  noteLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2e7d32',
    marginBottom: 6,
  },
  noteInput: {
    width: '100%',
    minHeight: 76,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#c8e6c9',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#333',
  },
  charCount: {
    fontSize: 11,
    color: '#888',
    textAlign: 'right',
    marginTop: 4,
  },
  errorBox: {
    width: '100%',
    backgroundColor: '#ffebee',
    borderColor: '#ef9a9a',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 13,
    color: '#c62828',
    textAlign: 'center',
    fontWeight: '600',
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 8,
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 5,
  },
  cancelBtn: {
    backgroundColor: '#e0e0e0',
  },
  cancelBtnText: {
    color: '#555',
    fontWeight: 'bold',
    fontSize: 15,
  },
  submitBtn: {
    backgroundColor: '#2e7d32',
  },
  submitBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  disabledBtn: {
    opacity: 0.7,
  },
});
