import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { ConfirmModal } from '@/components/game/confirm-modal';
import { GameHeader } from '@/components/game/game-header';
import { GameKeyboard } from '@/components/game/game-keyboard';
import { NameModal } from '@/components/game/name-modal';
import { RulesModal } from '@/components/game/rules-modal';
import { ScoreBreakdown } from '@/components/game/score-breakdown';
import { ToastBanner, type ToastMessage, type ToastTone } from '@/components/game/toast';
import { UsedWordsBar } from '@/components/game/used-words-bar';
import { WordBoard } from '@/components/game/word-board';
import { SeoHead } from '@/components/seo-head';
import { StatusMessage, type MessageTone } from '@/components/status-message';
import { AppIcon } from '@/components/ui/app-icon';
import { WordRequestModal } from '@/components/word-request-modal';
import {
  DICTIONARY_API_BASE_URL,
  isRequestableWord,
  type WordRequestResult,
} from '@/constants/dictionary-api';
import {
  loadPracticeStats,
  recordPracticeResult,
  type PracticeStats,
} from '@/constants/game-storage';
import {
  buildShareText,
  calculateScoreDetails,
  formatElapsedTime,
  matchesLengthFilter,
  WORD_LENGTH_FILTERS,
  type WordLengthFilter,
} from '@/constants/game-utils';
import { hapticError, hapticHop, hapticKeyPress, hapticWin } from '@/constants/haptics';
import {
  clearActivePlayerName,
  getActivePlayerName,
  getCleanName,
  resolvePlayerName,
  saveActivePlayerName,
  validatePlayerName,
} from '@/constants/player-identity';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const PRACTICE_SEO = <SeoHead {...ROUTE_SEO.practice} />;

const FALLBACK_WORDS_BY_FILTER: Record<WordLengthFilter, string[]> = {
  any: ['WATER', 'GREEN', 'CROAK', 'GARDEN', 'PLANET', 'MEADOW', 'TADPOLE', 'RAINBOW'],
  short: [
    'WATER',
    'GREEN',
    'CROAK',
    'MARSH',
    'RIVER',
    'LOTUS',
    'GARDEN',
    'PLANET',
    'MEADOW',
    'RIPPLE',
    'STREAM',
    'SPRING',
  ],
  medium: [
    'TADPOLE',
    'ORCHARD',
    'RAINBOW',
    'WETLAND',
    'CRICKET',
    'BLOSSOM',
    'BULLFROG',
    'WOODLAND',
    'WATERWAY',
    'SUNLIGHT',
    'HIGHLAND',
    'BLUEBIRD',
  ],
  long: [
    'AMPHIBIAN',
    'MARSHLAND',
    'DRAGONFLY',
    'WATERFALL',
    'MOONLIGHT',
    'SUNFLOWER',
    'WILDFLOWER',
    'STREAMLINE',
  ],
};

export const getRandomWord = async (filter: WordLengthFilter = 'any') => {
  const filterConfig = WORD_LENGTH_FILTERS.find((f) => f.key === filter);
  const params = new URLSearchParams();
  if (filterConfig?.minLength !== undefined) {
    params.set('minLength', String(filterConfig.minLength));
  }
  if (filterConfig?.maxLength !== undefined) {
    params.set('maxLength', String(filterConfig.maxLength));
  }
  const query = params.toString();
  const API_URL = query
    ? `${DICTIONARY_API_BASE_URL}/random?${query}`
    : `${DICTIONARY_API_BASE_URL}/random`;

  try {
    const response = await fetch(API_URL);
    if (!response.ok) {
      throw new Error(`Server responded with status: ${response.status}`);
    }
    const json = await response.json();
    const word = String(json.word || '').toUpperCase();
    if (word && (filter === 'any' || matchesLengthFilter(word, filter))) {
      return word;
    }
    // If worker didn't honor length filter yet, pick from length-appropriate fallbacks
    if (filter !== 'any') {
      const pool = FALLBACK_WORDS_BY_FILTER[filter];
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return word;
  } catch (error) {
    console.error('Error fetching random word:', error);
    const fallbacks = FALLBACK_WORDS_BY_FILTER[filter] || FALLBACK_WORDS_BY_FILTER.any;
    return fallbacks[Math.floor(Math.random() * fallbacks.length)];
  }
};

export default function PracticeScreen() {
  const { palette } = useAppTheme();
  const insets = useSafeInsets();

  const [TARGET_WORD, setTargetWord] = useState('');
  const [appIsReady, setAppIsReady] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [revealedPrefix, setRevealedPrefix] = useState('');
  const [revealedBeforeWin, setRevealedBeforeWin] = useState(1);
  const [userInput, setUserInput] = useState('');
  const [usedWords, setUsedWords] = useState<string[]>([]);
  const [turnCount, setTurnCount] = useState(0);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<MessageTone>('neutral');
  const [isGameOver, setIsGameOver] = useState(false);
  const [wasSkipped, setWasSkipped] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [hintCount, setHintCount] = useState(0);
  const [hintedLettersCount, setHintedLettersCount] = useState(0);
  const [savedName, setSavedName] = useState('');
  const [showNameModal, setShowNameModal] = useState(false);
  const [rejectedWord, setRejectedWord] = useState<string | null>(null);
  const [requestedWords, setRequestedWords] = useState<string[]>([]);
  const [showWordRequestModal, setShowWordRequestModal] = useState(false);
  const [lengthFilter, setLengthFilter] = useState<WordLengthFilter>('any');
  const [practiceStats, setPracticeStats] = useState<PracticeStats>({
    currentStreak: 0,
    bestStreak: 0,
    totalSolved: 0,
  });
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [roundResetKey, setRoundResetKey] = useState(0);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    icon?: 'lightbulb' | 'skip-forward' | 'user' | 'alert-triangle';
    onConfirm: () => void;
  } | null>(null);

  const isMountedRef = useRef(true);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setToast(null);
    }, 2800);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  // Load initial random word, saved name, and practice stats
  useEffect(() => {
    let active = true;

    Promise.all([getRandomWord('any'), getActivePlayerName(), loadPracticeStats()])
      .then(([word, saved, pStats]) => {
        if (!active) return;
        setPracticeStats(pStats);
        if (saved) {
          setSavedName(saved);
        } else {
          setShowRules(true);
        }
        if (word) {
          setTargetWord(word);
          setRevealedPrefix(word[0]);
          setRevealedBeforeWin(1);
          setMessage(`${word.length} letters. Starts with "${word[0]}"`);
          setMessageTone('neutral');
          if (saved) {
            const now = new Date();
            setStartTime(now);
            setCurrentTime(now);
          }
        }
        setAppIsReady(true);
      })
      .catch(() => {
        if (active) setAppIsReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Sync displayed player name when returning from another tab
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getActivePlayerName().then((saved) => {
        if (active) setSavedName(saved);
      });
      return () => {
        active = false;
      };
    }, [])
  );

  // Tick timer while active
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (startTime && !isGameOver) {
      interval = setInterval(() => {
        setCurrentTime(new Date());
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [startTime, isGameOver]);

  const handleNotYou = () => {
    setConfirmModal({
      title: 'Change Name',
      message: 'Clear your saved player name from this device?',
      confirmLabel: 'Change',
      destructive: true,
      icon: 'user',
      onConfirm: async () => {
        setConfirmModal(null);
        await clearActivePlayerName();
        setSavedName('');
      },
    });
  };

  const handleSaveName = async (rawName: string): Promise<string | null> => {
    const validation = validatePlayerName(rawName);
    if (!validation.ok) {
      return validation.message;
    }
    const resolved = await resolvePlayerName(rawName);
    if (!resolved) {
      return 'Please enter a valid name.';
    }
    await saveActivePlayerName(resolved.finalName);
    setSavedName(resolved.finalName);
    setShowNameModal(false);
    return null;
  };

  const handleCloseRules = () => {
    setShowRules(false);
    if (!startTime && !isGameOver) {
      const now = new Date();
      setStartTime(now);
      setCurrentTime(now);
    }
  };

  const confirmedPrefix = TARGET_WORD
    ? TARGET_WORD.slice(0, revealedPrefix.length + hintedLettersCount)
    : revealedPrefix;

  const effectiveInput = userInput.startsWith(confirmedPrefix)
    ? userInput
    : confirmedPrefix + userInput;
  const hasTypedLetters = effectiveInput.length > confirmedPrefix.length;

  const handleClearInput = () => {
    if (isGameOver || isValidating || !hasTypedLetters) return;
    hapticKeyPress();
    setUserInput('');
    setRejectedWord(null);
    if (messageTone === 'error') {
      setMessage(`${TARGET_WORD.length} letters. Starts with "${confirmedPrefix}"`);
      setMessageTone('neutral');
    }
  };

  const getElapsedSeconds = (finalEndTime: Date | null = endTime): number => {
    if (!startTime) return 0;
    const endMs =
      isGameOver && finalEndTime ? finalEndTime.getTime() : currentTime.getTime();
    return Math.max(0, (endMs - startTime.getTime()) / 1000);
  };

  const getScoreInfo = (
    finalTurnCount = turnCount,
    finalHintCount = hintCount,
    finalEndTime: Date | null = endTime
  ) => {
    const seconds = getElapsedSeconds(finalEndTime);
    return calculateScoreDetails(TARGET_WORD.length || 1, finalTurnCount, finalHintCount, seconds);
  };

  const startNewRound = async (filterOverride?: WordLengthFilter) => {
    const activeFilter = filterOverride ?? lengthFilter;
    setAppIsReady(false);
    setUserInput('');
    setUsedWords([]);
    setTurnCount(0);
    setEndTime(null);
    setIsGameOver(false);
    setWasSkipped(false);
    setStartTime(null);
    setHintCount(0);
    setHintedLettersCount(0);
    setRejectedWord(null);
    setShowWordRequestModal(false);
    setCopiedRecently(false);
    setShakeTrigger(0);
    setRoundResetKey((prev) => prev + 1);

    const word = await getRandomWord(activeFilter);
    if (!isMountedRef.current) return;

    if (word) {
      setTargetWord(word);
      setRevealedPrefix(word[0]);
      setRevealedBeforeWin(1);
      setMessage(`${word.length} letters. Starts with "${word[0]}"`);
      setMessageTone('neutral');
      const now = new Date();
      setStartTime(now);
      setCurrentTime(now);
    }
    setAppIsReady(true);
  };

  const handleSelectLengthFilter = (nextFilter: WordLengthFilter) => {
    if (nextFilter === lengthFilter) return;
    setLengthFilter(nextFilter);
    startNewRound(nextFilter);
  };

  const handleGetHint = () => {
    if (isGameOver) return;

    const nextIndex = revealedPrefix.length + hintedLettersCount;
    if (nextIndex >= TARGET_WORD.length) {
      showToast('All letters are already revealed!', 'info');
      return;
    }

    const nextLetter = TARGET_WORD[nextIndex];

    setConfirmModal({
      title: 'Use a Hint?',
      message: 'Reveal the next letter immediately? This adds a hint penalty to your practice score.',
      confirmLabel: 'Get Hint',
      icon: 'lightbulb',
      onConfirm: () => {
        setConfirmModal(null);
        hapticHop();
        setHintCount((prev) => prev + 1);
        setHintedLettersCount((prev) => prev + 1);
        setUserInput('');
        setRejectedWord(null);
        setMessage(`Hint: The next letter is "${nextLetter}"`);
        setMessageTone('hint');
      },
    });
  };

  const handleSkipWord = () => {
    if (isGameOver || !TARGET_WORD) return;

    setConfirmModal({
      title: 'Skip & Reveal Word?',
      message:
        'This reveals the secret word and resets your current practice streak so you can jump to a fresh word.',
      confirmLabel: 'Reveal Word',
      destructive: true,
      icon: 'skip-forward',
      onConfirm: async () => {
        setConfirmModal(null);
        const now = new Date();
        setRevealedPrefix(TARGET_WORD);
        setHintedLettersCount(0);
        setEndTime(now);
        setIsGameOver(true);
        setWasSkipped(true);
        setRejectedWord(null);
        setMessage(`The word was "${TARGET_WORD}".`);
        setMessageTone('info');

        const updatedStats = await recordPracticeResult(false);
        if (isMountedRef.current) {
          setPracticeStats(updatedStats);
        }
      },
    });
  };

  const getShareString = () => {
    const scoreInfo = getScoreInfo();
    return buildShareText({
      mode: 'practice',
      wordLength: TARGET_WORD.length || 1,
      revealedBeforeWin,
      turnCount,
      hintCount,
      elapsedSeconds: Math.floor(getElapsedSeconds()),
      scoreDisplay: scoreInfo.scoreDisplay,
    });
  };

  const copyScore = async (text: string) => {
    await Clipboard.setStringAsync(text);
    setCopiedRecently(true);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setCopiedRecently(false);
    }, 2200);
    showToast('Practice score copied to clipboard!', 'success');
  };

  const handleShare = async () => {
    const shareText = getShareString();
    if (Platform.OS === 'web') {
      await copyScore(shareText);
      return;
    }
    try {
      await Share.share({ message: shareText });
    } catch {
      await copyScore(shareText);
    }
  };

  async function handleSubmit() {
    if (isGameOver || isValidating || !TARGET_WORD) return;
    const effectiveInput = userInput.startsWith(confirmedPrefix)
      ? userInput
      : confirmedPrefix + userInput;
    const guess = effectiveInput.trim().toUpperCase();

    if (!guess) return;

    setRejectedWord(null);

    if (usedWords.includes(guess)) {
      hapticError();
      setShakeTrigger((prev) => prev + 1);
      setMessage(`You already used "${guess}".`);
      setMessageTone('error');
      return;
    }

    if (!guess.startsWith(revealedPrefix)) {
      hapticError();
      setShakeTrigger((prev) => prev + 1);
      setMessage(`Must start with "${revealedPrefix}".`);
      setMessageTone('error');
      return;
    }

    setIsValidating(true);
    if (guess !== TARGET_WORD) {
      try {
        const response = await fetch(`${DICTIONARY_API_BASE_URL}/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ word: guess }),
        });

        if (!response.ok) {
          throw new Error('Validation request failed');
        }

        const data = await response.json();
        if (!isMountedRef.current) return;
        if (!data.valid) {
          hapticError();
          setShakeTrigger((prev) => prev + 1);
          setMessage(`"${guess}" isn't in our dictionary.`);
          setMessageTone('error');
          if (isRequestableWord(guess)) {
            setRejectedWord(guess);
          }
          setIsValidating(false);
          return;
        }
      } catch (error) {
        if (!isMountedRef.current) return;
        console.error('Failed to validate word:', error);
        hapticError();
        setMessage('Connection error. Could not verify word.');
        setMessageTone('warning');
        setIsValidating(false);
        return;
      }
    }
    setIsValidating(false);

    setTurnCount((prev) => prev + 1);
    setUsedWords((prev) => [guess, ...prev]);

    if (guess === TARGET_WORD) {
      const now = new Date();
      hapticWin();
      setRevealedBeforeWin(revealedPrefix.length);
      setRevealedPrefix(TARGET_WORD);
      setEndTime(now);
      setIsGameOver(true);
      setWasSkipped(false);
      setHintedLettersCount(0);

      setMessage('BULLSEYE!\n\nYou solved the practice word!');
      setMessageTone('win');

      const updatedStats = await recordPracticeResult(true);
      if (isMountedRef.current) {
        setPracticeStats(updatedStats);
      }
      return;
    }

    if (revealedPrefix.length === TARGET_WORD.length - 1) {
      hapticError();
      setShakeTrigger((prev) => prev + 1);
      setMessage(`"${guess}" is not the secret word.`);
      setMessageTone('error');
      setUserInput('');
      return;
    }

    const nextIndex = revealedPrefix.length;
    const nextLetter = TARGET_WORD[nextIndex];
    const newPrefix = revealedPrefix + nextLetter;

    hapticHop();
    setRevealedPrefix(newPrefix);
    setUserInput('');
    setHintedLettersCount((prev) => Math.max(0, prev - 1));

    setMessage(`Nice! Next letter: ${nextLetter}`);
    setMessageTone('success');
  }

  const handleKeyPress = (key: string) => {
    if (isGameOver || isValidating) return;

    if (key === 'ENTER') {
      handleSubmit();
    } else if (key === '⌫') {
      setUserInput((prev) => {
        const current = prev.startsWith(confirmedPrefix) ? prev : confirmedPrefix + prev;
        if (current.length <= confirmedPrefix.length) {
          return current;
        }
        return current.slice(0, -1);
      });
    } else {
      setUserInput((prev) => {
        const current = prev.startsWith(confirmedPrefix) ? prev : confirmedPrefix + prev;
        if (current.length >= TARGET_WORD.length) {
          return current;
        }
        return current + key;
      });
    }
  };

  const handleWordRequestCompleted = (
    result: Extract<
      WordRequestResult,
      { status: 'submitted' | 'already_requested' | 'already_in_dictionary' }
    >
  ) => {
    setShowWordRequestModal(false);
    setRequestedWords((prev) => (prev.includes(result.word) ? prev : [...prev, result.word]));
    setRejectedWord(null);
    if (result.status === 'submitted') {
      setMessage(`Submitted "${result.word}" for dictionary review.`);
      setMessageTone('success');
    } else if (result.status === 'already_requested') {
      setMessage(`"${result.word}" has already been requested for review.`);
      setMessageTone('info');
    } else {
      setMessage(`"${result.word}" is already in the dictionary.`);
      setMessageTone('success');
    }
  };

  // Web physical keyboard listener (respects Cmd/Ctrl/Alt browser shortcuts)
  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        isGameOver ||
        showWordRequestModal ||
        showNameModal ||
        showRules ||
        confirmModal !== null
      ) {
        return;
      }
      const activeTag =
        typeof document !== 'undefined' ? document.activeElement?.tagName : undefined;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyPress('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyPress('⌫');
      } else if (e.key === 'Escape' && hasTypedLetters) {
        e.preventDefault();
        handleClearInput();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleKeyPress(e.key.toUpperCase());
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const openDefinition = () => {
    if (!TARGET_WORD) return;
    const url = `https://www.google.com/search?q=define+${TARGET_WORD.toLowerCase()}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) {
        Linking.openURL(url);
      } else {
        showToast('Could not open definition link.', 'error');
      }
    });
  };

  if (!appIsReady) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: palette.pageBg, paddingTop: insets.top },
        ]}
      >
        {PRACTICE_SEO}
        <ActivityIndicator size="large" color={palette.accent} />
        <Text style={[styles.loadingText, { color: palette.accentText }]}>
          Loading random word...
        </Text>
      </View>
    );
  }

  const scoreInfo = getScoreInfo();
  const elapsedSecondsDisplay = Math.floor(getElapsedSeconds());
  const showKeyboard = !isGameOver;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.pageBg, paddingTop: insets.top },
      ]}
    >
      {PRACTICE_SEO}

      <GameHeader
        savedName={savedName}
        onOpenRules={() => setShowRules(true)}
        onSetupName={() => setShowNameModal(true)}
        onChangeName={handleNotYou}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          showKeyboard && styles.scrollContentPlaying,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.contentColumn}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.titleText }]}>PRACTICE FROG</Text>
            <View style={styles.metaRow}>
              <Text style={[styles.stats, { color: palette.accentText }]}>
                Turn: {isGameOver ? turnCount : turnCount + 1} |{' '}
                {formatElapsedTime(elapsedSecondsDisplay, 'long')}
              </Text>
              {practiceStats.currentStreak > 0 ? (
                <View
                  style={[
                    styles.streakPill,
                    {
                      backgroundColor: palette.warningBg,
                      borderColor: palette.warningBorder,
                    },
                  ]}
                >
                  <AppIcon name="flame" size={13} color={palette.warningColor} />
                  <Text style={[styles.streakText, { color: palette.warningText }]}>
                    {practiceStats.currentStreak}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Word length filter bar */}
          <View style={styles.filterRow} accessibilityRole="radiogroup">
            {WORD_LENGTH_FILTERS.map((item) => {
              const active = lengthFilter === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? palette.accent : palette.surfaceBg,
                      borderColor: active ? palette.accent : palette.surfaceBorder,
                    },
                  ]}
                  onPress={() => handleSelectLengthFilter(item.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Word length ${item.label}`}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? '#ffffff' : palette.textSecondary },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.gameBody, showKeyboard && styles.gameBodyPlaying]}>
            <WordBoard
              targetWord={TARGET_WORD}
              revealedPrefix={revealedPrefix}
              hintedLettersCount={hintedLettersCount}
              userInput={userInput}
              isGameOver={isGameOver}
              isWin={isGameOver && !wasSkipped}
              shakeTrigger={shakeTrigger}
              resetTrigger={roundResetKey}
            />

          <View style={styles.inputArea}>
            <StatusMessage text={message} tone={messageTone} />

            {!isGameOver && rejectedWord && !requestedWords.includes(rejectedWord) ? (
              <TouchableOpacity
                style={[
                  styles.requestWordBtn,
                  {
                    backgroundColor: palette.accentSoftBg,
                    borderColor: palette.accentSoftBorder,
                  },
                ]}
                onPress={() => setShowWordRequestModal(true)}
                activeOpacity={0.7}
                testID="request-word-inline-btn"
                accessibilityRole="button"
              >
                <AppIcon name="plus-circle" size={15} color={palette.accent} />
                <Text style={[styles.requestWordBtnText, { color: palette.accentText }]}>
                  Request &quot;{rejectedWord}&quot; for dictionary
                </Text>
              </TouchableOpacity>
            ) : null}

            {isGameOver ? (
              <View
                style={[
                  styles.winBox,
                  {
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.accentSoftBorder,
                  },
                ]}
              >
                {!wasSkipped ? (
                  <ScoreBreakdown
                    turnCount={turnCount}
                    elapsedSeconds={elapsedSecondsDisplay}
                    scoreDisplay={scoreInfo.scoreDisplay}
                    hintCount={hintCount}
                    isDaily={false}
                  />
                ) : (
                  <Text style={[styles.skippedNote, { color: palette.textSecondary }]}>
                    Round skipped — streak reset. Ready for the next word?
                  </Text>
                )}

                <TouchableOpacity
                  style={[styles.playAgainBtn, { backgroundColor: palette.accent }]}
                  onPress={() => startNewRound()}
                  accessibilityRole="button"
                >
                  <Text style={styles.playAgainBtnText}>PLAY AGAIN</Text>
                </TouchableOpacity>

                <View style={styles.winActionsRow}>
                  <TouchableOpacity
                    style={[
                      styles.secondaryActionBtn,
                      {
                        backgroundColor: palette.accentSoftBg,
                        borderColor: palette.accentSoftBorder,
                      },
                    ]}
                    onPress={openDefinition}
                    accessibilityRole="button"
                  >
                    <AppIcon name="book-open" size={16} color={palette.accent} />
                    <Text style={[styles.secondaryActionText, { color: palette.accentText }]}>
                      See Definition
                    </Text>
                  </TouchableOpacity>

                  {!wasSkipped ? (
                    <TouchableOpacity
                      style={[styles.shareInlineBtn, { backgroundColor: palette.shareBg }]}
                      onPress={handleShare}
                      accessibilityRole="button"
                    >
                      <AppIcon
                        name={copiedRecently ? 'check-circle' : 'share'}
                        size={16}
                        color={palette.shareText}
                      />
                      <Text style={[styles.shareInlineText, { color: palette.shareText }]}>
                        {copiedRecently ? 'COPIED!' : 'SHARE'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ) : (
              <>
                <View style={styles.controlsRow}>
                  <TouchableOpacity
                    style={[
                      styles.hintBtn,
                      {
                        backgroundColor: palette.hintBg,
                        borderColor: palette.hintBorder,
                      },
                    ]}
                    onPress={handleGetHint}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Get a letter hint"
                  >
                    <AppIcon name="lightbulb" size={16} color={palette.hintText} />
                    <Text style={[styles.hintBtnText, { color: palette.hintText }]}>
                      GET HINT
                    </Text>
                  </TouchableOpacity>

                  {hasTypedLetters ? (
                    <TouchableOpacity
                      style={[
                        styles.clearBtn,
                        messageTone === 'error'
                          ? {
                              backgroundColor: palette.errorBg,
                              borderColor: palette.errorBorder,
                            }
                          : {
                              backgroundColor: palette.surfaceBg,
                              borderColor: palette.surfaceBorder,
                            },
                      ]}
                      onPress={handleClearInput}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Clear typed letters"
                      testID="clear-guess-btn"
                    >
                      <AppIcon
                        name="x"
                        size={15}
                        color={
                          messageTone === 'error'
                            ? palette.errorText
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.clearBtnText,
                          {
                            color:
                              messageTone === 'error'
                                ? palette.errorText
                                : palette.textSecondary,
                          },
                        ]}
                      >
                        CLEAR
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.skipBtn,
                      {
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.surfaceBorder,
                      },
                    ]}
                    onPress={handleSkipWord}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Skip and reveal word"
                    testID="practice-skip-btn"
                  >
                    <AppIcon name="skip-forward" size={16} color={palette.textSecondary} />
                    <Text style={[styles.skipBtnText, { color: palette.textSecondary }]}>
                      SKIP
                    </Text>
                  </TouchableOpacity>
                </View>

                <UsedWordsBar usedWords={usedWords} />
              </>
            )}
          </View>
          </View>
        </View>
      </ScrollView>

      {showKeyboard ? (
        <View style={styles.keyboardDock} testID="keyboard-dock">
          <GameKeyboard
            onKeyPress={handleKeyPress}
            onClear={handleClearInput}
            isValidating={isValidating}
            disabled={isGameOver}
          />
        </View>
      ) : null}

      <RulesModal
        visible={showRules}
        mode="practice"
        hasStarted={Boolean(startTime) || isGameOver}
        onClose={handleCloseRules}
      />

      <NameModal
        visible={showNameModal}
        initialName={savedName ? getCleanName(savedName) : ''}
        description="Enter your name to personalize your app display."
        onCancel={() => setShowNameModal(false)}
        onSave={handleSaveName}
      />

      <ConfirmModal
        visible={confirmModal !== null}
        title={confirmModal?.title ?? ''}
        message={confirmModal?.message ?? ''}
        confirmLabel={confirmModal?.confirmLabel ?? 'Confirm'}
        destructive={confirmModal?.destructive ?? false}
        icon={confirmModal?.icon ?? 'alert-triangle'}
        onConfirm={() => confirmModal?.onConfirm()}
        onCancel={() => setConfirmModal(null)}
      />

      <WordRequestModal
        visible={showWordRequestModal}
        word={rejectedWord ?? ''}
        mode="practice"
        onClose={() => setShowWordRequestModal(false)}
        onCompleted={handleWordRequestCompleted}
      />

      <ToastBanner toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  scrollContentPlaying: {
    paddingBottom: 12,
  },
  gameBody: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 14,
  },
  gameBodyPlaying: {
    paddingTop: 14,
  },
  keyboardDock: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 44,
  },
  contentColumn: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignItems: 'center',
  },
  header: {
    marginTop: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  title: {
    fontSize: Platform.OS === 'android' ? 30 : 34,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  stats: {
    fontSize: 15,
    fontWeight: '700',
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  inputArea: {
    width: '100%',
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
  },
  hintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 18,
  },
  hintBtnText: {
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 15,
  },
  clearBtnText: {
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  skipBtnText: {
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  requestWordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 16,
    marginTop: -4,
    marginBottom: 12,
  },
  requestWordBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  winBox: {
    width: '100%',
    alignItems: 'center',
    padding: 22,
    borderRadius: 22,
    borderWidth: 1.5,
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  skippedNote: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
    fontWeight: '600',
  },
  playAgainBtn: {
    paddingVertical: 13,
    paddingHorizontal: 28,
    borderRadius: 999,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  playAgainBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  winActionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  shareInlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  shareInlineText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
