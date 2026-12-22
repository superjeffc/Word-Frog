import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { RushHud, type RushTimeDelta } from '@/components/game/rush-hud';
import { RushRecapCard } from '@/components/game/rush-recap-card';
import { ToastBanner, type ToastMessage, type ToastTone } from '@/components/game/toast';
import { UsedWordsBar } from '@/components/game/used-words-bar';
import { WordBoard } from '@/components/game/word-board';
import { SeoHead } from '@/components/seo-head';
import { StatusMessage, type MessageTone } from '@/components/status-message';
import { AppIcon } from '@/components/ui/app-icon';
import { DICTIONARY_API_BASE_URL } from '@/constants/dictionary-api';
import {
  clearRushProgress,
  loadRushCompletion,
  loadRushProgress,
  loadRushStats,
  recordRushStats,
  saveRushCompletion,
  saveRushProgress,
  type RushCompletionSummary,
  type RushPlayerStats,
} from '@/constants/game-storage';
import { formatDisplayDate, getTimeUntilLocalMidnight } from '@/constants/game-utils';
import { hapticError, hapticHop, hapticKeyPress, hapticWin } from '@/constants/haptics';
import {
  clearActivePlayerName,
  generateAlphanumericSuffix,
  getActivePlayerName,
  getCleanName,
  hasIdentityRushedDate,
  isSamePlayerIdentity,
  markIdentityRushDate,
  PROFANITY_ERROR_MESSAGE,
  resolvePlayerName,
  saveActivePlayerName,
  validatePlayerName,
} from '@/constants/player-identity';
import {
  buildRushShareText,
  calculateRushWordPoints,
  fetchDailyRushDeck,
  fetchRandomRushWord,
  formatRushScore,
  getRushTimeBonus,
  LEADERBOARD_API_BASE_URL,
  RUSH_INITIAL_SECONDS,
  RUSH_MAX_SECONDS,
  RUSH_PEEK_COST_SECONDS,
  RUSH_SKIP_COST_SECONDS,
  type RushMode,
  type RushWordHistoryItem,
} from '@/constants/rush-utils';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const RUSH_SEO = <SeoHead {...ROUTE_SEO.rush} />;
const SOLVE_TRANSITION_MS = 420;
const TIMER_TICK_MS = 100;

const EMPTY_RUSH_STATS: RushPlayerStats = {
  dailyRunsPlayed: 0,
  bestDailyScore: 0,
  bestDailyWords: 0,
  bestRandomScore: 0,
  bestRandomWords: 0,
  bestStreak: 0,
  totalWordsSolved: 0,
};

type RushPhase = 'ready' | 'playing' | 'finished';

export const getRushLocalDateString = () => new Date().toLocaleDateString('en-CA');

export default function RushScreen() {
  const { palette } = useAppTheme();
  const insets = useSafeInsets();

  const [mode, setMode] = useState<RushMode>('daily');
  const [phase, setPhase] = useState<RushPhase>('ready');
  const [appIsReady, setAppIsReady] = useState(false);
  const [isStartingRun, setIsStartingRun] = useState(false);

  // Player identity & daily completion status
  const [savedName, setSavedName] = useState('');
  const [alreadyRushedDaily, setAlreadyRushedDaily] = useState(false);
  const [dailySummary, setDailySummary] = useState<RushCompletionSummary | null>(null);
  const [finishedSummary, setFinishedSummary] = useState<RushCompletionSummary | null>(null);
  const [rushStats, setRushStats] = useState<RushPlayerStats>(EMPTY_RUSH_STATS);
  const [activeDate, setActiveDate] = useState(() => getRushLocalDateString());
  const [displayDate, setDisplayDate] = useState(() =>
    Platform.OS === 'web' ? '' : formatDisplayDate(getRushLocalDateString())
  );
  const [countdownText, setCountdownText] = useState(() => getTimeUntilLocalMidnight());

  // Leaderboard submission state (for Daily Rush)
  const [leaderboardName, setLeaderboardName] = useState('');
  const [leaderboardNameError, setLeaderboardNameError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);

  // Active gameplay state
  const [targetWord, setTargetWord] = useState('');
  const [wordIndex, setWordIndex] = useState(0);
  const [revealedPrefix, setRevealedPrefix] = useState('');
  const [userInput, setUserInput] = useState('');
  const [usedWords, setUsedWords] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [wordsSolved, setWordsSolved] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [remainingMs, setRemainingMs] = useState(RUSH_INITIAL_SECONDS * 1000);
  const [isWordWinBurst, setIsWordWinBurst] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<MessageTone>('neutral');
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [boardResetKey, setBoardResetKey] = useState(0);
  const [timeDelta, setTimeDelta] = useState<RushTimeDelta | null>(null);

  // Modals & UI helpers
  const [showRules, setShowRules] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    icon?: 'user' | 'alert-triangle';
    onConfirm: () => void;
  } | null>(null);

  // Mutable refs for accurate real-time loop without stale closures
  const isMountedRef = useRef(true);
  const phaseRef = useRef<RushPhase>('ready');
  const modeRef = useRef<RushMode>('daily');
  const activeDateRef = useRef<string>(getRushLocalDateString());
  const savedNameRef = useRef('');
  const deckRef = useRef<string[]>([]);
  const usedTargetsRef = useRef<Set<string>>(new Set());
  const startedAtMsRef = useRef<number>(0);
  const endsAtMsRef = useRef<number>(0);
  const pausedRemainingMsRef = useRef<number | null>(null);
  const isTransitioningRef = useRef(false);
  const runFinishedRef = useRef(false);
  const wordSessionIdRef = useRef(0);
  const solvedCheckIdRef = useRef(0);

  // Latest run metrics mirrored into refs so finishRun always captures exact values
  const targetWordRef = useRef('');
  const wordIndexRef = useRef(0);
  const wordGuessesRef = useRef(0);
  const scoreRef = useRef(0);
  const wordsSolvedRef = useRef(0);
  const currentStreakRef = useRef(0);
  const bestStreakRef = useRef(0);
  const totalGuessesRef = useRef(0);
  const peeksRef = useRef(0);
  const skipsRef = useRef(0);
  const historyRef = useRef<RushWordHistoryItem[]>([]);

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    savedNameRef.current = savedName;
  }, [savedName]);

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setToast(null);
    }, 2400);
  }, []);

  const flashTimeDelta = useCallback((label: string, tone: 'gain' | 'loss') => {
    if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
    setTimeDelta({ id: Date.now(), label, tone });
    deltaTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setTimeDelta(null);
    }, 1100);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const refreshRushStats = useCallback(async (name: string) => {
    const stats = await loadRushStats(name);
    if (isMountedRef.current) {
      setRushStats(stats);
    }
  }, []);

  const submitRushScoreToWorker = useCallback(
    async (
      usernameToSubmit: string,
      summary: RushCompletionSummary,
      id: string,
      { isNamedAutoSubmit }: { isNamedAutoSubmit: boolean }
    ) => {
      if (isNamedAutoSubmit) setIsSubmitting(true);
      try {
        let currentName = usernameToSubmit;
        if (isNamedAutoSubmit && !currentName.includes('#')) {
          currentName = `${getCleanName(usernameToSubmit)}#${generateAlphanumericSuffix()}`;
        }

        const buildPayload = (nameForBody: string) => ({
          username: nameForBody,
          score: summary.score,
          date: summary.date,
          uuid: id,
          words_solved: summary.wordsSolved,
          best_streak: summary.bestStreak,
          guesses: summary.guesses,
          peeks: summary.peeks,
          skips: summary.skips,
          duration_seconds: summary.durationSeconds,
        });

        let response = await fetch(`${LEADERBOARD_API_BASE_URL}/rush-submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload(currentName)),
        });

        if (!isNamedAutoSubmit) return;

        let result = await response.json();
        let attempts = 0;

        while (
          (response.status === 409 ||
            (response.status === 400 && result?.error === 'Submission failed')) &&
          attempts < 5
        ) {
          attempts += 1;
          currentName = `${getCleanName(usernameToSubmit)}#${generateAlphanumericSuffix()}`;
          response = await fetch(`${LEADERBOARD_API_BASE_URL}/rush-submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildPayload(currentName)),
          });
          result = await response.json();
        }

        if (!isMountedRef.current) return;

        if (response.ok) {
          setHasSubmitted(true);
          if (currentName !== usernameToSubmit) {
            await saveActivePlayerName(currentName);
            savedNameRef.current = currentName;
            setSavedName(currentName);
          }
          await markIdentityRushDate(currentName, summary.date);
          await saveRushCompletion(currentName, summary);
        }
      } catch (err) {
        console.error('Rush score auto-submission failed:', err);
      } finally {
        if (isNamedAutoSubmit && isMountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    []
  );

  const checkDailyRushStatus = useCallback(async (nameToCheck: string, targetDate: string) => {
    const checkId = ++solvedCheckIdRef.current;

    if (!nameToCheck || !nameToCheck.trim()) {
      setAlreadyRushedDaily(false);
      setDailySummary(null);
      return false;
    }

    try {
      const rushedLocally = await hasIdentityRushedDate(nameToCheck, targetDate);
      if (!isMountedRef.current || solvedCheckIdRef.current !== checkId) return false;
      if (rushedLocally) {
        const summary = await loadRushCompletion(nameToCheck, targetDate);
        if (!isMountedRef.current || solvedCheckIdRef.current !== checkId) return false;
        setDailySummary(summary);
        setAlreadyRushedDaily(true);
        return true;
      }
      setAlreadyRushedDaily(false);
      setDailySummary(null);
    } catch (e) {
      console.error('Error checking local Daily Rush status:', e);
    }

    // Background verification against server Rush leaderboard
    (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 3000) : null;
      try {
        const response = await fetch(
          `${LEADERBOARD_API_BASE_URL}/rush-leaderboard?date=${targetDate}&v=2&username=${encodeURIComponent(
            nameToCheck
          )}`,
          ...(controller ? [{ signal: controller.signal }] : [])
        );
        if (!response.ok) return;
        const json = await response.json();
        const players = Array.isArray(json?.players) ? json.players : [];
        const foundInTop = players.some(
          (p: any) => p?.username && isSamePlayerIdentity(p.username, nameToCheck)
        );
        const foundInRank = Boolean(
          json?.user_rank?.username &&
            isSamePlayerIdentity(json.user_rank.username, nameToCheck)
        );

        if (
          (foundInTop || foundInRank) &&
          isMountedRef.current &&
          solvedCheckIdRef.current === checkId &&
          activeDateRef.current === targetDate
        ) {
          await markIdentityRushDate(nameToCheck, targetDate);
          const localSummary = await loadRushCompletion(nameToCheck, targetDate);
          const serverEntry =
            json?.user_rank ||
            players.find((p: any) => p?.username && isSamePlayerIdentity(p.username, nameToCheck));
          const resolvedSummary: RushCompletionSummary | null =
            localSummary ||
            (serverEntry
              ? {
                  mode: 'daily',
                  date: targetDate,
                  score: Number(serverEntry.score) || 0,
                  wordsSolved: Number(serverEntry.words_solved) || 0,
                  bestStreak: Number(serverEntry.best_streak) || 0,
                  guesses: Number(serverEntry.guesses) || 0,
                  peeks: Number(serverEntry.peeks) || 0,
                  skips: Number(serverEntry.skips) || 0,
                  durationSeconds: Number(serverEntry.duration_seconds) || RUSH_INITIAL_SECONDS,
                  history: [],
                }
              : null);

          if (
            isMountedRef.current &&
            solvedCheckIdRef.current === checkId &&
            activeDateRef.current === targetDate
          ) {
            setDailySummary(resolvedSummary);
            setAlreadyRushedDaily(true);
          }
        }
      } catch {
        // Silently ignore background verification failures
      } finally {
        if (timeoutId !== null) clearTimeout(timeoutId);
      }
    })();

    return false;
  }, []);

  const persistActiveDailyProgress = useCallback(
    (overrides?: {
      wordIndex?: number;
      revealedPrefix?: string;
      usedWords?: string[];
      wordGuesses?: number;
      score?: number;
      wordsSolved?: number;
      currentStreak?: number;
      bestStreak?: number;
      totalGuesses?: number;
      peeks?: number;
      skips?: number;
      endsAtMs?: number;
      history?: RushWordHistoryItem[];
    }) => {
      if (modeRef.current !== 'daily' || phaseRef.current !== 'playing' || runFinishedRef.current) {
        return;
      }
      if (deckRef.current.length === 0) return;

      saveRushProgress({
        date: activeDateRef.current,
        deck: deckRef.current,
        wordIndex: overrides?.wordIndex ?? wordIndexRef.current,
        revealedPrefix: overrides?.revealedPrefix ?? revealedPrefix,
        usedWords: overrides?.usedWords ?? usedWords,
        wordGuesses: overrides?.wordGuesses ?? wordGuessesRef.current,
        score: overrides?.score ?? scoreRef.current,
        wordsSolved: overrides?.wordsSolved ?? wordsSolvedRef.current,
        currentStreak: overrides?.currentStreak ?? currentStreakRef.current,
        bestStreak: overrides?.bestStreak ?? bestStreakRef.current,
        totalGuesses: overrides?.totalGuesses ?? totalGuessesRef.current,
        peeks: overrides?.peeks ?? peeksRef.current,
        skips: overrides?.skips ?? skipsRef.current,
        startedAtMs: startedAtMsRef.current,
        endsAtMs: overrides?.endsAtMs ?? endsAtMsRef.current,
        history: overrides?.history ?? historyRef.current,
      });
    },
    [revealedPrefix, usedWords]
  );

  const finishRun = useCallback(
    async (nowMs: number = Date.now(), { skipTimeoutWord = false } = {}) => {
      if (runFinishedRef.current) return;
      runFinishedRef.current = true;
      wordSessionIdRef.current += 1;
      isTransitioningRef.current = false;
      pausedRemainingMsRef.current = null;
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }

      const activeMode = modeRef.current;
      const runDate = activeDateRef.current;
      const activeWord = targetWordRef.current;

      const finalHistory = [...historyRef.current];
      if (!skipTimeoutWord && activeWord) {
        const alreadyRecordedLast =
          finalHistory.length > 0 &&
          finalHistory[finalHistory.length - 1].word === activeWord &&
          finalHistory[finalHistory.length - 1].outcome !== 'timeout';
        if (!alreadyRecordedLast) {
          finalHistory.push({
            word: activeWord,
            outcome: 'timeout',
            points: 0,
            guesses: wordGuessesRef.current,
          });
        }
      }

      const durationSeconds = Math.max(
        1,
        Math.round((nowMs - (startedAtMsRef.current || nowMs - RUSH_INITIAL_SECONDS * 1000)) / 1000)
      );

      const summary: RushCompletionSummary = {
        mode: activeMode,
        date: runDate,
        score: scoreRef.current,
        wordsSolved: wordsSolvedRef.current,
        bestStreak: bestStreakRef.current,
        guesses: totalGuessesRef.current,
        peeks: peeksRef.current,
        skips: skipsRef.current,
        durationSeconds,
        history: finalHistory,
      };

      hapticWin();
      setRemainingMs(0);
      setIsValidating(false);
      setIsWordWinBurst(false);
      historyRef.current = finalHistory;
      setFinishedSummary(summary);
      setPhase('finished');
      phaseRef.current = 'finished';

      const currentSavedName = savedNameRef.current;

      if (activeMode === 'daily') {
        await clearRushProgress();
        setDailySummary(summary);
        setAlreadyRushedDaily(true);

        await saveRushCompletion(currentSavedName, summary);
        const updatedStats = await recordRushStats(currentSavedName, summary);
        if (isMountedRef.current) {
          setRushStats(updatedStats);
        }

        const newId = Crypto.randomUUID();
        setSubmissionId(newId);
        setHasSubmitted(false);
        setLeaderboardNameError(null);

        if (currentSavedName && validatePlayerName(currentSavedName).ok) {
          try {
            await markIdentityRushDate(currentSavedName, runDate);
          } catch (err) {
            console.error('Error marking rush date:', err);
          }
          submitRushScoreToWorker(currentSavedName, summary, newId, {
            isNamedAutoSubmit: true,
          });
        } else {
          if (currentSavedName) {
            await clearActivePlayerName();
            savedNameRef.current = '';
            setSavedName('');
            setLeaderboardName('');
          }
          submitRushScoreToWorker(newId, summary, newId, {
            isNamedAutoSubmit: false,
          });
        }
      } else {
        const updatedStats = await recordRushStats(currentSavedName, summary);
        if (isMountedRef.current) {
          setRushStats(updatedStats);
        }
      }
    },
    [submitRushScoreToWorker]
  );

  // Initialize Rush screen & check for any active/resumable Daily Rush run
  const initializeRushScreen = useCallback(async () => {
    const today = getRushLocalDateString();
    activeDateRef.current = today;

    try {
      const [saved, savedProgress] = await Promise.all([
        getActivePlayerName(),
        loadRushProgress(today),
      ]);
      if (!isMountedRef.current) return;

      setActiveDate(today);
      setDisplayDate(formatDisplayDate(today));
      savedNameRef.current = saved;
      setSavedName(saved);
      setLeaderboardName(saved ? getCleanName(saved) : '');

      const [rushedLocally] = await Promise.all([
        checkDailyRushStatus(saved, today),
        refreshRushStats(saved),
      ]);
      if (!isMountedRef.current) return;

      // Resume an in-progress Daily Rush if one exists and hasn't already completed
      if (!rushedLocally && savedProgress && savedProgress.date === today) {
        deckRef.current = savedProgress.deck;
        usedTargetsRef.current = new Set(savedProgress.deck.slice(0, savedProgress.wordIndex + 1));
        const word = savedProgress.deck[savedProgress.wordIndex] || savedProgress.deck[0];

        modeRef.current = 'daily';
        setMode('daily');
        startedAtMsRef.current = savedProgress.startedAtMs;
        endsAtMsRef.current = savedProgress.endsAtMs;
        targetWordRef.current = word;
        wordIndexRef.current = savedProgress.wordIndex;
        wordGuessesRef.current = savedProgress.wordGuesses;
        scoreRef.current = savedProgress.score;
        wordsSolvedRef.current = savedProgress.wordsSolved;
        currentStreakRef.current = savedProgress.currentStreak;
        bestStreakRef.current = savedProgress.bestStreak;
        totalGuessesRef.current = savedProgress.totalGuesses;
        peeksRef.current = savedProgress.peeks;
        skipsRef.current = savedProgress.skips;
        historyRef.current = savedProgress.history;

        setTargetWord(word);
        setWordIndex(savedProgress.wordIndex);
        setRevealedPrefix(savedProgress.revealedPrefix || word[0]);
        setUserInput('');
        setUsedWords(savedProgress.usedWords || []);
        setScore(savedProgress.score);
        setWordsSolved(savedProgress.wordsSolved);
        setCurrentStreak(savedProgress.currentStreak);
        setBoardResetKey((prev) => prev + 1);

        const now = Date.now();
        const left = Math.max(0, savedProgress.endsAtMs - now);

        if (left <= 0) {
          runFinishedRef.current = false;
          setAppIsReady(true);
          await finishRun(savedProgress.endsAtMs);
          return;
        }

        runFinishedRef.current = false;
        isTransitioningRef.current = false;
        pausedRemainingMsRef.current = null;
        setRemainingMs(left);
        setMessage(`${word.length} letters. Starts with "${savedProgress.revealedPrefix || word[0]}"`);
        setMessageTone('neutral');
        setPhase('playing');
        phaseRef.current = 'playing';
      }
    } catch (err) {
      console.error('Rush initialization error:', err);
    } finally {
      if (isMountedRef.current) {
        setAppIsReady(true);
      }
    }
  }, [checkDailyRushStatus, finishRun, refreshRushStats]);

  const hasInitializedRef = useRef(false);

  // Initialize on first focus, sync player name, and handle day rollover without disrupting an active run
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const today = getRushLocalDateString();

      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        void initializeRushScreen();
        return () => {
          active = false;
        };
      }

      if (phaseRef.current !== 'playing' && activeDateRef.current !== today) {
        activeDateRef.current = today;
        setActiveDate(today);
        setDisplayDate(formatDisplayDate(today));
        setPhase('ready');
        phaseRef.current = 'ready';
        setFinishedSummary(null);
        setAlreadyRushedDaily(false);
        setDailySummary(null);
        void initializeRushScreen();
        return () => {
          active = false;
        };
      }

      getActivePlayerName()
        .then(async (stored) => {
          if (!active || !isMountedRef.current) return;
          if (stored !== savedNameRef.current) {
            savedNameRef.current = stored;
            setSavedName(stored);
            setLeaderboardName(stored ? getCleanName(stored) : '');
            await Promise.all([
              checkDailyRushStatus(stored, activeDateRef.current),
              refreshRushStats(stored),
            ]);
          }
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }, [checkDailyRushStatus, initializeRushScreen, refreshRushStats])
  );

  // Active Rush countdown timer loop
  useEffect(() => {
    if (phase !== 'playing') return;

    const interval = setInterval(() => {
      if (runFinishedRef.current || isTransitioningRef.current) return;
      const now = Date.now();
      const left = Math.max(0, endsAtMsRef.current - now);
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(interval);
        finishRun(now);
      }
    }, TIMER_TICK_MS);

    return () => clearInterval(interval);
  }, [phase, finishRun]);

  // Midnight countdown ticker when Daily Rush is complete
  useEffect(() => {
    const showCountdown =
      (mode === 'daily' && alreadyRushedDaily) ||
      (phase === 'finished' && finishedSummary?.mode === 'daily');
    if (!showCountdown) return;

    const timer = setInterval(() => {
      setCountdownText(getTimeUntilLocalMidnight());
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, alreadyRushedDaily, phase, finishedSummary]);

  const prefetchRandomWords = useCallback(async (neededUpToIndex: number) => {
    while (deckRef.current.length <= neededUpToIndex + 2) {
      const nextIdx = deckRef.current.length;
      const nextWord = await fetchRandomRushWord(usedTargetsRef.current, nextIdx);
      usedTargetsRef.current.add(nextWord);
      deckRef.current.push(nextWord);
    }
  }, []);

  const loadWordAtIndex = useCallback(
    async (nextIndex: number, { resumeFromPause = false } = {}) => {
      wordSessionIdRef.current += 1;

      let nextWord = deckRef.current[nextIndex];
      if (!nextWord) {
        nextWord = await fetchRandomRushWord(usedTargetsRef.current, nextIndex);
        usedTargetsRef.current.add(nextWord);
        deckRef.current[nextIndex] = nextWord;
      }

      if (!isMountedRef.current || runFinishedRef.current) return;

      targetWordRef.current = nextWord;
      wordIndexRef.current = nextIndex;
      wordGuessesRef.current = 0;

      setTargetWord(nextWord);
      setWordIndex(nextIndex);
      setRevealedPrefix(nextWord[0]);
      setUserInput('');
      setUsedWords([]);
      setIsWordWinBurst(false);
      setIsValidating(false);
      setShakeTrigger(0);
      setBoardResetKey((prev) => prev + 1);
      setMessage(`${nextWord.length} letters. Starts with "${nextWord[0]}"`);
      setMessageTone('neutral');

      if (resumeFromPause && pausedRemainingMsRef.current !== null) {
        const resumedEndsAt = Date.now() + pausedRemainingMsRef.current;
        endsAtMsRef.current = resumedEndsAt;
        setRemainingMs(pausedRemainingMsRef.current);
        pausedRemainingMsRef.current = null;
      }
      isTransitioningRef.current = false;

      if (modeRef.current === 'daily') {
        persistActiveDailyProgress({
          wordIndex: nextIndex,
          revealedPrefix: nextWord[0],
          usedWords: [],
          wordGuesses: 0,
          endsAtMs: endsAtMsRef.current,
        });
      }

      // Keep buffer warm in background so next word transition has zero wait
      if (modeRef.current === 'random' || nextIndex >= deckRef.current.length - 3) {
        prefetchRandomWords(nextIndex + 1).catch(() => {});
      }
    },
    [persistActiveDailyProgress, prefetchRandomWords]
  );

  const startRushRun = useCallback(
    async (targetMode: RushMode) => {
      if (isStartingRun) return;
      if (targetMode === 'daily' && alreadyRushedDaily) return;

      setIsStartingRun(true);
      modeRef.current = targetMode;
      setMode(targetMode);

      try {
        const today = getRushLocalDateString();
        activeDateRef.current = today;
        setActiveDate(today);
        setDisplayDate(formatDisplayDate(today));

        let initialDeck: string[] = [];
        usedTargetsRef.current = new Set();

        if (targetMode === 'daily') {
          const fetched = await fetchDailyRushDeck(today);
          initialDeck = fetched.words;
          usedTargetsRef.current = new Set(initialDeck);
        } else {
          // Fetch 3 words in parallel so start + first transitions are instant
          const firstThree = await Promise.all([
            fetchRandomRushWord(usedTargetsRef.current, 0),
            fetchRandomRushWord(usedTargetsRef.current, 1),
            fetchRandomRushWord(usedTargetsRef.current, 2),
          ]);
          for (const w of firstThree) {
            if (!usedTargetsRef.current.has(w)) {
              usedTargetsRef.current.add(w);
              initialDeck.push(w);
            }
          }
          if (initialDeck.length === 0) {
            initialDeck = ['WATER', 'GARDEN', 'PLANET'];
          }
        }

        if (!isMountedRef.current) return;

        deckRef.current = initialDeck;
        const firstWord = initialDeck[0];
        const now = Date.now();
        const endsAt = now + RUSH_INITIAL_SECONDS * 1000;

        runFinishedRef.current = false;
        isTransitioningRef.current = false;
        pausedRemainingMsRef.current = null;
        wordSessionIdRef.current += 1;

        startedAtMsRef.current = now;
        endsAtMsRef.current = endsAt;
        targetWordRef.current = firstWord;
        wordIndexRef.current = 0;
        wordGuessesRef.current = 0;
        scoreRef.current = 0;
        wordsSolvedRef.current = 0;
        currentStreakRef.current = 0;
        bestStreakRef.current = 0;
        totalGuessesRef.current = 0;
        peeksRef.current = 0;
        skipsRef.current = 0;
        historyRef.current = [];

        setTargetWord(firstWord);
        setWordIndex(0);
        setRevealedPrefix(firstWord[0]);
        setUserInput('');
        setUsedWords([]);
        setScore(0);
        setWordsSolved(0);
        setCurrentStreak(0);
        setRemainingMs(RUSH_INITIAL_SECONDS * 1000);
        setIsWordWinBurst(false);
        setIsValidating(false);
        setFinishedSummary(null);
        setHasSubmitted(false);
        setSubmissionId(null);
        setLeaderboardNameError(null);
        setCopiedRecently(false);
        setTimeDelta(null);
        setShakeTrigger(0);
        setBoardResetKey((prev) => prev + 1);
        setMessage(`${firstWord.length} letters. Starts with "${firstWord[0]}"`);
        setMessageTone('neutral');

        hapticHop();
        setPhase('playing');
        phaseRef.current = 'playing';

        if (targetMode === 'daily') {
          saveRushProgress({
            date: today,
            deck: initialDeck,
            wordIndex: 0,
            revealedPrefix: firstWord[0],
            usedWords: [],
            wordGuesses: 0,
            score: 0,
            wordsSolved: 0,
            currentStreak: 0,
            bestStreak: 0,
            totalGuesses: 0,
            peeks: 0,
            skips: 0,
            startedAtMs: now,
            endsAtMs: endsAt,
            history: [],
          });
        } else {
          prefetchRandomWords(1).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to start Rush run:', err);
        showToast('Could not start Rush. Try again.', 'error');
      } finally {
        if (isMountedRef.current) {
          setIsStartingRun(false);
        }
      }
    },
    [alreadyRushedDaily, isStartingRun, prefetchRandomWords, showToast]
  );

  const effectiveInput = userInput.startsWith(revealedPrefix)
    ? userInput
    : revealedPrefix + userInput;
  const hasTypedLetters = effectiveInput.length > revealedPrefix.length;

  const handleClearInput = () => {
    if (phase !== 'playing' || isValidating || isTransitioningRef.current || !hasTypedLetters) {
      return;
    }
    hapticKeyPress();
    setUserInput('');
    if (messageTone === 'error') {
      setMessage(`${targetWord.length} letters. Starts with "${revealedPrefix}"`);
      setMessageTone('neutral');
    }
  };

  const handlePeek = () => {
    if (
      phase !== 'playing' ||
      isValidating ||
      isTransitioningRef.current ||
      runFinishedRef.current ||
      !targetWord
    ) {
      return;
    }

    if (revealedPrefix.length >= targetWord.length - 1) {
      showToast('Only 1 letter left!', 'info');
      return;
    }

    const now = Date.now();
    const newEndsAt = endsAtMsRef.current - RUSH_PEEK_COST_SECONDS * 1000;
    endsAtMsRef.current = newEndsAt;
    const left = Math.max(0, newEndsAt - now);

    const nextPeeks = peeksRef.current + 1;
    peeksRef.current = nextPeeks;

    flashTimeDelta(`-${RUSH_PEEK_COST_SECONDS}s`, 'loss');
    setRemainingMs(left);

    if (left <= 0) {
      hapticError();
      finishRun(now);
      return;
    }

    const nextLetter = targetWord[revealedPrefix.length];
    const nextPrefix = revealedPrefix + nextLetter;
    hapticHop();
    setRevealedPrefix(nextPrefix);
    setUserInput('');
    setMessage(`Peek: "${nextLetter}" (-${RUSH_PEEK_COST_SECONDS}s)`);
    setMessageTone('hint');

    persistActiveDailyProgress({
      revealedPrefix: nextPrefix,
      peeks: nextPeeks,
      endsAtMs: newEndsAt,
    });
  };

  const handleSkip = () => {
    if (
      phase !== 'playing' ||
      isValidating ||
      isTransitioningRef.current ||
      runFinishedRef.current ||
      !targetWord
    ) {
      return;
    }

    const now = Date.now();
    const newEndsAt = endsAtMsRef.current - RUSH_SKIP_COST_SECONDS * 1000;
    endsAtMsRef.current = newEndsAt;
    const left = Math.max(0, newEndsAt - now);

    const skippedWord = targetWord;
    const nextSkips = skipsRef.current + 1;
    skipsRef.current = nextSkips;

    currentStreakRef.current = 0;
    setCurrentStreak(0);

    const nextHistory: RushWordHistoryItem[] = [
      ...historyRef.current,
      {
        word: skippedWord,
        outcome: 'skipped',
        points: 0,
        guesses: wordGuessesRef.current,
      },
    ];
    historyRef.current = nextHistory;

    flashTimeDelta(`-${RUSH_SKIP_COST_SECONDS}s`, 'loss');
    showToast(`Skipped "${skippedWord}" (-${RUSH_SKIP_COST_SECONDS}s)`, 'warning');
    setRemainingMs(left);

    if (left <= 0) {
      hapticError();
      finishRun(now, { skipTimeoutWord: true });
      return;
    }

    hapticError();
    loadWordAtIndex(wordIndexRef.current + 1);
  };

  const handleSubmit = async () => {
    if (
      phase !== 'playing' ||
      isValidating ||
      isTransitioningRef.current ||
      runFinishedRef.current ||
      !targetWord
    ) {
      return;
    }

    const currentSessionId = wordSessionIdRef.current;
    const currentInput = userInput.startsWith(revealedPrefix)
      ? userInput
      : revealedPrefix + userInput;
    const guess = currentInput.trim().toUpperCase();

    if (!guess) return;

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
    if (guess !== targetWord) {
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
        if (
          !isMountedRef.current ||
          runFinishedRef.current ||
          wordSessionIdRef.current !== currentSessionId
        ) {
          return;
        }
        if (!data.valid) {
          hapticError();
          setShakeTrigger((prev) => prev + 1);
          setMessage(`"${guess}" isn't in our dictionary.`);
          setMessageTone('error');
          setIsValidating(false);
          return;
        }
      } catch (error) {
        if (
          !isMountedRef.current ||
          runFinishedRef.current ||
          wordSessionIdRef.current !== currentSessionId
        ) {
          return;
        }
        console.error('Rush validation error:', error);
        hapticError();
        setMessage('Connection error. Could not verify word.');
        setMessageTone('warning');
        setIsValidating(false);
        return;
      }
    }
    setIsValidating(false);

    if (runFinishedRef.current || wordSessionIdRef.current !== currentSessionId) {
      return;
    }

    const nextWordGuesses = wordGuessesRef.current + 1;
    const nextTotalGuesses = totalGuessesRef.current + 1;
    const nextUsedWords = [guess, ...usedWords];

    wordGuessesRef.current = nextWordGuesses;
    totalGuessesRef.current = nextTotalGuesses;
    setUsedWords(nextUsedWords);

    if (guess === targetWord) {
      const now = Date.now();
      const nextSolved = wordsSolvedRef.current + 1;
      const nextStreak = currentStreakRef.current + 1;
      const nextBestStreak = Math.max(bestStreakRef.current, nextStreak);
      const pts = calculateRushWordPoints({
        wordLength: targetWord.length,
        revealedBeforeWin: revealedPrefix.length,
        newStreak: nextStreak,
      });
      const timeBonusSec = getRushTimeBonus(nextSolved);

      const currentRemaining = Math.max(0, endsAtMsRef.current - now);
      const nextRemaining = Math.min(
        RUSH_MAX_SECONDS * 1000,
        currentRemaining + timeBonusSec * 1000
      );

      const nextScore = scoreRef.current + pts.totalPoints;
      const nextHistory: RushWordHistoryItem[] = [
        ...historyRef.current,
        {
          word: targetWord,
          outcome: 'solved',
          points: pts.totalPoints,
          guesses: nextWordGuesses,
        },
      ];

      wordsSolvedRef.current = nextSolved;
      currentStreakRef.current = nextStreak;
      bestStreakRef.current = nextBestStreak;
      scoreRef.current = nextScore;
      historyRef.current = nextHistory;

      // Freeze countdown during the brief celebratory leap so player keeps 100% of their time
      isTransitioningRef.current = true;
      pausedRemainingMsRef.current = nextRemaining;
      endsAtMsRef.current = now + nextRemaining;

      hapticWin();
      setWordsSolved(nextSolved);
      setCurrentStreak(nextStreak);
      setScore(nextScore);
      setRemainingMs(nextRemaining);
      setRevealedPrefix(targetWord);
      setUserInput('');
      setIsWordWinBurst(true);
      flashTimeDelta(`+${timeBonusSec}s`, 'gain');

      const streakLabel = nextStreak >= 2 ? ` · 🔥${nextStreak}` : '';
      setMessage(`SOLVED! +${pts.totalPoints} pts · +${timeBonusSec}s${streakLabel}`);
      setMessageTone('win');

      const nextIdx = wordIndexRef.current + 1;
      persistActiveDailyProgress({
        wordIndex: nextIdx,
        revealedPrefix: deckRef.current[nextIdx]?.[0] || '',
        usedWords: [],
        wordGuesses: 0,
        score: nextScore,
        wordsSolved: nextSolved,
        currentStreak: nextStreak,
        bestStreak: nextBestStreak,
        totalGuesses: nextTotalGuesses,
        endsAtMs: now + nextRemaining,
        history: nextHistory,
      });

      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => {
        loadWordAtIndex(nextIdx, { resumeFromPause: true });
      }, SOLVE_TRANSITION_MS);
      return;
    }

    if (revealedPrefix.length === targetWord.length - 1) {
      hapticError();
      setShakeTrigger((prev) => prev + 1);
      setMessage(`"${guess}" is not the secret word.`);
      setMessageTone('error');
      setUserInput('');
      persistActiveDailyProgress({
        usedWords: nextUsedWords,
        wordGuesses: nextWordGuesses,
        totalGuesses: nextTotalGuesses,
      });
      return;
    }

    const nextLetter = targetWord[revealedPrefix.length];
    const newPrefix = revealedPrefix + nextLetter;
    hapticHop();
    setRevealedPrefix(newPrefix);
    setUserInput('');
    setMessage(`Nice! Next letter: ${nextLetter}`);
    setMessageTone('success');

    persistActiveDailyProgress({
      revealedPrefix: newPrefix,
      usedWords: nextUsedWords,
      wordGuesses: nextWordGuesses,
      totalGuesses: nextTotalGuesses,
    });
  };

  const handleKeyPress = (key: string) => {
    if (
      phase !== 'playing' ||
      isValidating ||
      isTransitioningRef.current ||
      runFinishedRef.current
    ) {
      return;
    }

    if (key === 'ENTER') {
      handleSubmit();
    } else if (key === '⌫') {
      setUserInput((prev) => {
        const current = prev.startsWith(revealedPrefix) ? prev : revealedPrefix + prev;
        if (current.length <= revealedPrefix.length) return current;
        return current.slice(0, -1);
      });
    } else {
      setUserInput((prev) => {
        const current = prev.startsWith(revealedPrefix) ? prev : revealedPrefix + prev;
        if (current.length >= targetWord.length) return current;
        return current + key;
      });
    }
  };

  // Web physical keyboard listener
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
        phase !== 'playing' ||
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

  const handleSubmitLeaderboardName = async () => {
    const summary = finishedSummary || dailySummary;
    if (!summary || summary.mode !== 'daily') return;

    const validation = validatePlayerName(leaderboardName);
    if (!validation.ok) {
      hapticError();
      setLeaderboardNameError(validation.message);
      showToast(validation.message, 'warning');
      return;
    }

    setLeaderboardNameError(null);
    setIsSubmitting(true);

    try {
      const resolved = await resolvePlayerName(leaderboardName);
      if (!resolved) {
        setLeaderboardNameError('Please enter a valid name.');
        setIsSubmitting(false);
        return;
      }

      let finalName = resolved.finalName;
      const baseName = resolved.baseName;
      const submitUuid = submissionId || Crypto.randomUUID();

      const buildPayload = (nameForBody: string) => ({
        username: nameForBody,
        score: summary.score,
        date: summary.date,
        uuid: submitUuid,
        words_solved: summary.wordsSolved,
        best_streak: summary.bestStreak,
        guesses: summary.guesses,
        peeks: summary.peeks,
        skips: summary.skips,
        duration_seconds: summary.durationSeconds,
      });

      let response = await fetch(`${LEADERBOARD_API_BASE_URL}/rush-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(finalName)),
      });

      let result = await response.json();
      let attempts = 0;

      while (
        (response.status === 409 ||
          (response.status === 400 && result?.error === 'Submission failed')) &&
        attempts < 5
      ) {
        attempts += 1;
        finalName = `${baseName}#${generateAlphanumericSuffix()}`;
        response = await fetch(`${LEADERBOARD_API_BASE_URL}/rush-submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload(finalName)),
        });
        result = await response.json();
      }

      if (!isMountedRef.current) return;

      if (
        response.status === 400 &&
        (result.code === 'PROFANITY_NOT_ALLOWED' || result.error === 'Invalid name')
      ) {
        hapticError();
        const msg = result.error || PROFANITY_ERROR_MESSAGE;
        setLeaderboardNameError(msg);
        showToast(msg, 'warning');
      } else if (
        response.status === 409 ||
        (response.status === 400 && result.error === 'Submission failed')
      ) {
        showToast('Someone already used that name today! Try another.', 'warning');
      } else if (response.ok) {
        setHasSubmitted(true);
        setLeaderboardNameError(null);
        await saveActivePlayerName(finalName);
        await markIdentityRushDate(finalName, summary.date);
        await saveRushCompletion(finalName, summary);
        savedNameRef.current = finalName;
        setSavedName(finalName);
        setLeaderboardName(baseName);
        await refreshRushStats(finalName);
        showToast('Rush score submitted to the leaderboard!', 'success');
      } else {
        throw new Error(result.error || 'Submission failed');
      }
    } catch {
      if (isMountedRef.current) {
        showToast('Could not connect to the leaderboard.', 'error');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleNotYou = () => {
    if (phase === 'playing') return;
    setConfirmModal({
      title: 'Change Name',
      message: 'Clear your saved player name from this device so you can switch or enter a new name?',
      confirmLabel: 'Change',
      destructive: true,
      icon: 'user',
      onConfirm: async () => {
        setConfirmModal(null);
        solvedCheckIdRef.current += 1;
        await clearActivePlayerName();
        savedNameRef.current = '';
        setSavedName('');
        setLeaderboardName('');
        setAlreadyRushedDaily(false);
        setDailySummary(null);
        await refreshRushStats('');
      },
    });
  };

  const handleSaveName = async (rawName: string): Promise<string | null> => {
    const validation = validatePlayerName(rawName);
    if (!validation.ok) return validation.message;
    const resolved = await resolvePlayerName(rawName);
    if (!resolved) return 'Please enter a valid name.';

    await saveActivePlayerName(resolved.finalName);
    savedNameRef.current = resolved.finalName;
    setSavedName(resolved.finalName);
    setLeaderboardName(resolved.baseName);
    setLeaderboardNameError(null);
    setShowNameModal(false);

    await Promise.all([
      checkDailyRushStatus(resolved.finalName, activeDateRef.current),
      refreshRushStats(resolved.finalName),
    ]);
    return null;
  };

  const copyShare = async (text: string) => {
    await Clipboard.setStringAsync(text);
    setCopiedRecently(true);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setCopiedRecently(false);
    }, 2200);
    showToast('Rush score card copied to clipboard!', 'success');
  };

  const handleShare = async (summary: RushCompletionSummary) => {
    const shareText = buildRushShareText({
      mode: summary.mode,
      date: summary.date,
      score: summary.score,
      wordsSolved: summary.wordsSolved,
      bestStreak: summary.bestStreak,
      peeks: summary.peeks,
      skips: summary.skips,
      durationSeconds: summary.durationSeconds,
    });

    if (Platform.OS === 'web') {
      await copyShare(shareText);
      return;
    }
    try {
      await Share.share({ message: shareText });
    } catch {
      await copyShare(shareText);
    }
  };

  const openDefinition = (word: string) => {
    if (!word) return;
    const url = `https://www.google.com/search?q=define+${word.toLowerCase()}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) {
        Linking.openURL(url);
      } else {
        showToast('Could not open definition link.', 'error');
      }
    });
  };

  const handleSwitchMode = (nextMode: RushMode) => {
    if (phase === 'playing' || nextMode === mode) return;
    setMode(nextMode);
    modeRef.current = nextMode;
    setPhase('ready');
    phaseRef.current = 'ready';
    setFinishedSummary(null);
  };

  const handleOpenRushLeaderboard = () => {
    router.navigate({ pathname: '/leaderboard', params: { tab: 'rush' } } as any);
  };

  if (!appIsReady) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: palette.pageBg, paddingTop: insets.top },
        ]}
      >
        {RUSH_SEO}
        <ActivityIndicator size="large" color={palette.accent} />
        <Text style={[styles.loadingText, { color: palette.accentText }]}>
          Loading Daily Rush...
        </Text>
      </View>
    );
  }

  const showKeyboard = phase === 'playing';
  const showDailyCompletedOnReady = phase === 'ready' && mode === 'daily' && alreadyRushedDaily;
  const activeRecapSummary: RushCompletionSummary | null =
    phase === 'finished'
      ? finishedSummary
      : showDailyCompletedOnReady
      ? dailySummary || {
          mode: 'daily',
          date: activeDate,
          score: 0,
          wordsSolved: 0,
          bestStreak: 0,
          guesses: 0,
          peeks: 0,
          skips: 0,
          durationSeconds: RUSH_INITIAL_SECONDS,
          history: [],
        }
      : null;

  const canPeek =
    phase === 'playing' &&
    Boolean(targetWord) &&
    revealedPrefix.length < targetWord.length - 1;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.pageBg, paddingTop: insets.top },
      ]}
    >
      {RUSH_SEO}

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
            <View style={styles.titleRow}>
              <AppIcon name="zap" size={22} color={palette.titleText} />
              <Text style={[styles.title, { color: palette.titleText }]}>
                {mode === 'daily' ? 'DAILY RUSH' : 'RANDOM RUSH'}
              </Text>
            </View>
            {phase !== 'playing' ? (
              <Text style={[styles.subtitle, { color: palette.accentText }]}>
                {mode === 'daily'
                  ? `${displayDate || 'Today'} · Same deck for all frogs`
                  : 'Unlimited 60s arcade word blitz'}
              </Text>
            ) : null}
          </View>

          {/* Mode Toggle (hidden while actively racing the clock) */}
          {phase !== 'playing' ? (
            <View
              style={[
                styles.modeBar,
                { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
              ]}
              accessibilityRole="radiogroup"
            >
              <TouchableOpacity
                style={[
                  styles.modeTab,
                  mode === 'daily' && { backgroundColor: palette.accent },
                ]}
                onPress={() => handleSwitchMode('daily')}
                accessibilityRole="radio"
                accessibilityState={{ selected: mode === 'daily' }}
                testID="rush-mode-daily"
              >
                <AppIcon
                  name="zap"
                  size={14}
                  color={mode === 'daily' ? '#ffffff' : palette.textSecondary}
                />
                <Text
                  style={[
                    styles.modeTabText,
                    { color: mode === 'daily' ? '#ffffff' : palette.textSecondary },
                  ]}
                >
                  Daily Rush
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeTab,
                  mode === 'random' && { backgroundColor: palette.accent },
                ]}
                onPress={() => handleSwitchMode('random')}
                accessibilityRole="radio"
                accessibilityState={{ selected: mode === 'random' }}
                testID="rush-mode-random"
              >
                <AppIcon
                  name="sparkles"
                  size={14}
                  color={mode === 'random' ? '#ffffff' : palette.textSecondary}
                />
                <Text
                  style={[
                    styles.modeTabText,
                    { color: mode === 'random' ? '#ffffff' : palette.textSecondary },
                  ]}
                >
                  Random Rush
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {phase === 'playing' ? (
            <View style={styles.playingBody}>
              <RushHud
                remainingMs={remainingMs}
                score={score}
                wordsSolved={wordsSolved}
                currentStreak={currentStreak}
                wordNumber={wordIndex + 1}
                timeDelta={timeDelta}
              />

              <WordBoard
                targetWord={targetWord}
                revealedPrefix={revealedPrefix}
                hintedLettersCount={0}
                userInput={userInput}
                isGameOver={isWordWinBurst}
                isWin={isWordWinBurst}
                shakeTrigger={shakeTrigger}
                resetTrigger={boardResetKey}
              />

              <View style={styles.inputArea}>
                <StatusMessage text={message} tone={messageTone} />

                <View style={styles.controlsRow}>
                  <TouchableOpacity
                    style={[
                      styles.actionChipBtn,
                      {
                        backgroundColor: palette.hintBg,
                        borderColor: palette.hintBorder,
                      },
                      !canPeek && { opacity: 0.5 },
                    ]}
                    onPress={handlePeek}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Peek next letter, costs ${RUSH_PEEK_COST_SECONDS} seconds`}
                    testID="rush-peek-btn"
                  >
                    <AppIcon name="lightbulb" size={14} color={palette.hintText} />
                    <Text style={[styles.actionChipText, { color: palette.hintText }]}>
                      PEEK (-{RUSH_PEEK_COST_SECONDS}s)
                    </Text>
                  </TouchableOpacity>

                  {hasTypedLetters ? (
                    <TouchableOpacity
                      style={[
                        styles.clearChipBtn,
                        {
                          backgroundColor: palette.cancelBg,
                          borderColor: palette.cancelBorder,
                        },
                      ]}
                      onPress={handleClearInput}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Clear typed letters"
                      testID="rush-clear-btn"
                    >
                      <AppIcon name="x" size={14} color={palette.cancelText} />
                      <Text style={[styles.actionChipText, { color: palette.cancelText }]}>
                        CLEAR
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.actionChipBtn,
                      {
                        backgroundColor: palette.errorBg,
                        borderColor: palette.errorBorder,
                      },
                    ]}
                    onPress={handleSkip}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Skip word, costs ${RUSH_SKIP_COST_SECONDS} seconds`}
                    testID="rush-skip-btn"
                  >
                    <AppIcon name="skip-forward" size={14} color={palette.errorText} />
                    <Text style={[styles.actionChipText, { color: palette.errorText }]}>
                      SKIP (-{RUSH_SKIP_COST_SECONDS}s)
                    </Text>
                  </TouchableOpacity>
                </View>

                <UsedWordsBar usedWords={usedWords} />
              </View>
            </View>
          ) : activeRecapSummary ? (
            <RushRecapCard
              summary={activeRecapSummary}
              alreadyPlayedToday={showDailyCompletedOnReady}
              countdownText={countdownText}
              copiedRecently={copiedRecently}
              showNameSubmit={phase === 'finished' && activeRecapSummary.mode === 'daily'}
              hasSubmitted={hasSubmitted}
              isSubmitting={isSubmitting}
              leaderboardName={leaderboardName}
              leaderboardNameError={leaderboardNameError}
              onChangeLeaderboardName={(val) => {
                setLeaderboardName(val);
                if (leaderboardNameError) setLeaderboardNameError(null);
              }}
              onSubmitLeaderboard={handleSubmitLeaderboardName}
              onShare={() => handleShare(activeRecapSummary)}
              onOpenLeaderboard={handleOpenRushLeaderboard}
              onOpenDefinition={openDefinition}
              onPlayRandomRush={() => startRushRun('random')}
              onPlayDailyRush={() => startRushRun('daily')}
              hasCompletedDailyToday={alreadyRushedDaily}
            />
          ) : (
            /* Pre-Run Briefing Card */
            <View
              style={[
                styles.briefingCard,
                { backgroundColor: palette.surfaceBg, borderColor: palette.accentSoftBorder },
              ]}
              testID="rush-start-card"
            >
              <Image
                source={require('../../assets/images/frog.webp')}
                style={styles.briefingMascot}
              />
              <Text style={[styles.briefingTitle, { color: palette.titleText }]}>
                {mode === 'daily' ? "Ready for Today's Rush?" : 'Endless 60-Second Blitz'}
              </Text>
              <Text style={[styles.briefingSubtitle, { color: palette.textSecondary }]}>
                {mode === 'daily'
                  ? 'One ranked run per day on today’s escalating word pond. Beat the clock and climb the Rush Leaderboard!'
                  : 'Practice your speed on fresh random words. No daily limit — chase a new personal best!'}
              </Text>

              <View style={styles.rulesPillsGrid}>
                <View
                  style={[
                    styles.rulePill,
                    { backgroundColor: palette.accentSoftBg, borderColor: palette.accentSoftBorder },
                  ]}
                >
                  <AppIcon name="clock" size={16} color={palette.accent} />
                  <Text style={[styles.rulePillValue, { color: palette.titleText }]}>60s Clock</Text>
                  <Text style={[styles.rulePillHint, { color: palette.textSecondary }]}>
                    +8s per solve
                  </Text>
                </View>

                <View
                  style={[
                    styles.rulePill,
                    { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                  ]}
                >
                  <AppIcon name="flame" size={16} color={palette.warningColor} />
                  <Text style={[styles.rulePillValue, { color: palette.warningText }]}>
                    Combo Pts
                  </Text>
                  <Text style={[styles.rulePillHint, { color: palette.textSecondary }]}>
                    Early leaps &amp; streaks
                  </Text>
                </View>

                <View
                  style={[
                    styles.rulePill,
                    { backgroundColor: palette.infoBg, borderColor: palette.infoBorder },
                  ]}
                >
                  <AppIcon name="lightbulb" size={16} color={palette.infoColor} />
                  <Text style={[styles.rulePillValue, { color: palette.infoText }]}>
                    Fast Rescue
                  </Text>
                  <Text style={[styles.rulePillHint, { color: palette.textSecondary }]}>
                    Peek -4s · Skip -8s
                  </Text>
                </View>
              </View>

              {(mode === 'daily' && rushStats.bestDailyScore > 0) ||
              (mode === 'random' && rushStats.bestRandomScore > 0) ? (
                <View
                  style={[
                    styles.pbBanner,
                    { backgroundColor: palette.inputBg, borderColor: palette.divider },
                  ]}
                >
                  <AppIcon name="trophy" size={14} color={palette.gold} />
                  <Text style={[styles.pbText, { color: palette.textSecondary }]}>
                    Personal Best:{' '}
                    <Text style={[styles.pbStrong, { color: palette.titleText }]}>
                      {formatRushScore(
                        mode === 'daily' ? rushStats.bestDailyScore : rushStats.bestRandomScore
                      )}{' '}
                      pts
                    </Text>{' '}
                    ({mode === 'daily' ? rushStats.bestDailyWords : rushStats.bestRandomWords}{' '}
                    words)
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.startBtn,
                  { backgroundColor: palette.accent },
                  isStartingRun && { opacity: 0.7 },
                ]}
                onPress={() => startRushRun(mode)}
                disabled={isStartingRun}
                accessibilityRole="button"
                testID="rush-start-btn"
              >
                {isStartingRun ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <AppIcon name="zap" size={18} color="#ffffff" />
                    <Text style={styles.startBtnText}>
                      {mode === 'daily' ? 'START DAILY RUSH' : 'START RANDOM RUSH'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.leaderboardLinkBtn}
                onPress={handleOpenRushLeaderboard}
                accessibilityRole="button"
                testID="rush-briefing-leaderboard-btn"
              >
                <AppIcon name="trophy" size={14} color={palette.accent} />
                <Text style={[styles.leaderboardLinkText, { color: palette.accentText }]}>
                  View Today&apos;s Rush Leaderboard
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {showKeyboard ? (
        <View
          style={[
            styles.keyboardDock,
            { backgroundColor: palette.pageBg, borderTopColor: palette.divider },
          ]}
          testID="rush-keyboard-dock"
        >
          <GameKeyboard
            onKeyPress={handleKeyPress}
            onClear={handleClearInput}
            isValidating={isValidating}
            disabled={isWordWinBurst}
          />
        </View>
      ) : null}

      <RulesModal
        visible={showRules}
        mode="rush"
        hasStarted={phase === 'playing'}
        onClose={() => setShowRules(false)}
      />

      <NameModal
        visible={showNameModal}
        initialName={savedName ? getCleanName(savedName) : ''}
        description="Set a display name to post your Daily Rush scores to the global leaderboard."
        onSave={handleSaveName}
        onCancel={() => setShowNameModal(false)}
      />

      <ConfirmModal
        visible={confirmModal !== null}
        title={confirmModal?.title || ''}
        message={confirmModal?.message || ''}
        confirmLabel={confirmModal?.confirmLabel || 'Confirm'}
        destructive={confirmModal?.destructive}
        icon={confirmModal?.icon}
        onConfirm={() => confirmModal?.onConfirm()}
        onCancel={() => setConfirmModal(null)}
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
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  scrollContentPlaying: {
    paddingBottom: 10,
  },
  contentColumn: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: Platform.OS === 'android' ? 24 : 28,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  modeBar: {
    width: '100%',
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  playingBody: {
    width: '100%',
    alignItems: 'center',
  },
  inputArea: {
    width: '100%',
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  actionChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  clearChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  actionChipText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  briefingCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  briefingMascot: {
    width: 64,
    height: 64,
    resizeMode: 'contain',
    marginBottom: 8,
  },
  briefingTitle: {
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  briefingSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 16,
  },
  rulesPillsGrid: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  rulePill: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 3,
  },
  rulePillValue: {
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  rulePillHint: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  pbBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  pbText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  pbStrong: {
    fontWeight: '900',
  },
  startBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
  },
  startBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  leaderboardLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  leaderboardLinkText: {
    fontSize: 13,
    fontWeight: '800',
  },
  keyboardDock: {
    width: '100%',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'web' ? 10 : 8,
    paddingHorizontal: 4,
  },
});
