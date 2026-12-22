import React, { useEffect } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { useAppTheme } from '@/hooks/theme-context';

interface RulesModalProps {
  visible: boolean;
  mode: 'daily' | 'practice' | 'rush';
  hasStarted: boolean;
  onClose: () => void;
}

export function RulesModal({ visible, mode, hasStarted, onClose }: RulesModalProps) {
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
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const ctaText = hasStarted
    ? 'GOT IT'
    : mode === 'daily'
    ? "LET'S JUMP IN!"
    : mode === 'rush'
    ? 'READY TO RUSH!'
    : 'START PRACTICING!';

  const modalTitle =
    mode === 'daily' ? 'How to Play' : mode === 'rush' ? 'Daily Rush' : 'Practice Mode';

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: palette.overlayBg }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
          ]}
        >
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: palette.titleText }]}>
              {modalTitle}
            </Text>
            <Image
              source={require('../../assets/images/froghead.webp')}
              style={styles.frogIcon}
            />
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {mode === 'daily' ? (
              <View style={styles.ruleSection}>
                <Text style={[styles.goalText, { color: palette.accentText }]}>
                  Guess the <Text style={styles.bold}>Secret Word</Text> in as few turns as possible!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>1. Start Small: </Text>
                  You begin with only the first letter revealed.
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>2. Reveal Letters: </Text>
                  Submit <Text style={styles.italic}>any</Text> valid word starting with the shown letters to reveal the <Text style={styles.bold}>next letter</Text>.
                </Text>

                <View style={styles.warningRow}>
                  <AppIcon name="alert-triangle" size={15} color={palette.errorColor} />
                  <Text style={[styles.warningText, { color: palette.errorText }]}>
                    Previous guesses cannot be re-used!
                  </Text>
                </View>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>3. Take the Leap: </Text>
                  Think you know the Secret Word? Type it in at any time to <Text style={styles.bold}>win instantly</Text>!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>4. Hints &amp; Scoring: </Text>
                  Fewer turns earn <Text style={styles.bold}>+100 pts</Text> each, with speed as a tie-breaker. Using a <Text style={styles.bold}>Hint</Text> reveals the next letter but ranks below no-hint solvers.
                </Text>

                <View
                  style={[
                    styles.tipBox,
                    {
                      backgroundColor: palette.accentSoftBg,
                      borderLeftColor: palette.accent,
                    },
                  ]}
                >
                  <Text style={[styles.tipText, { color: palette.accentText }]}>
                    <Text style={styles.bold}>Pro Tip:</Text> Short valid prefix words still advance the frog one letter—save big guesses for when you think you have the secret word!
                  </Text>
                </View>
              </View>
            ) : mode === 'rush' ? (
              <View style={styles.ruleSection}>
                <Text style={[styles.goalText, { color: palette.accentText }]}>
                  Race the <Text style={styles.bold}>60-Second Clock</Text> across a rapid-fire pond of words!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>1. Same Word Frog Rules: </Text>
                  Submit any valid word starting with the shown letters to reveal the next letter—or type the exact word anytime to solve it!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>2. Refill the Clock: </Text>
                  Every solved word refills <Text style={styles.bold}>+8s</Text> (tapering after 10 &amp; 20 words, capped at 60s) and builds your streak bonus.
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>3. Fast Scoring: </Text>
                  Earn <Text style={styles.bold}>100 pts</Text> per solve, <Text style={styles.bold}>+25 pts</Text> per unrevealed letter for bold early leaps, and up to <Text style={styles.bold}>+125 pts</Text> streak bonus!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>4. Instant Rescue: </Text>
                  Tap <Text style={styles.bold}>Peek (-4s)</Text> to reveal a letter right away, or <Text style={styles.bold}>Skip (-8s)</Text> to jump to the next word (resets streak).
                </Text>

                <View
                  style={[
                    styles.tipBox,
                    {
                      backgroundColor: palette.accentSoftBg,
                      borderLeftColor: palette.accent,
                    },
                  ]}
                >
                  <Text style={[styles.tipText, { color: palette.accentText }]}>
                    <Text style={styles.bold}>Fair Daily Competition:</Text> Everyone faces the exact same escalating word deck in Daily Rush (1 ranked run per day). Switch to Random Rush anytime for unlimited blitz practice!
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.ruleSection}>
                <Text style={[styles.goalText, { color: palette.accentText }]}>
                  Train with unlimited <Text style={styles.bold}>Random Words</Text> and filter by length!
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>1. Unlimited Play: </Text>
                  Build a practice streak or switch between 5–6, 7–8, and 9+ letter words.
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>2. Same Rules: </Text>
                  Submit any valid word starting with the revealed letters to hop forward. Type the secret word anytime to win.
                </Text>

                <Text style={[styles.ruleItem, { color: palette.textPrimary }]}>
                  <Text style={styles.bold}>3. Stuck? </Text>
                  Use <Text style={styles.bold}>Hint</Text> to peek at the next letter or <Text style={styles.bold}>Skip</Text> to reveal the word and try a new one.
                </Text>

                <View style={styles.warningRow}>
                  <AppIcon name="info" size={15} color={palette.infoColor} />
                  <Text style={[styles.warningText, { color: palette.infoText }]}>
                    Practice scores stay local and are not posted to the daily leaderboard.
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: palette.accent }]}
            onPress={onClose}
            accessibilityRole="button"
            testID="rules-modal-close-btn"
          >
            <Text style={styles.closeButtonText}>{ctaText}</Text>
          </TouchableOpacity>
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
    paddingVertical: 24,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 14,
  },
  title: {
    fontSize: Platform.OS === 'android' ? 21 : 24,
    fontWeight: '800',
  },
  frogIcon: {
    width: 36,
    height: 36,
    resizeMode: 'contain',
  },
  scroll: {
    width: '100%',
  },
  ruleSection: {
    width: '100%',
    paddingHorizontal: 2,
  },
  goalText: {
    fontSize: Platform.OS === 'android' ? 14 : 16,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 22,
  },
  ruleItem: {
    fontSize: Platform.OS === 'android' ? 13 : 14,
    marginBottom: 12,
    lineHeight: 21,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  warningText: {
    fontSize: Platform.OS === 'android' ? 12 : 14,
    fontWeight: '600',
    lineHeight: 20,
    flexShrink: 1,
  },
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  tipBox: {
    padding: 12,
    borderRadius: 12,
    borderLeftWidth: 4,
    marginTop: 4,
    marginBottom: 6,
  },
  tipText: {
    fontSize: Platform.OS === 'android' ? 12 : 13,
    lineHeight: 19,
  },
  closeButton: {
    paddingVertical: 13,
    paddingHorizontal: 32,
    borderRadius: 25,
    marginTop: 16,
    minWidth: 180,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
