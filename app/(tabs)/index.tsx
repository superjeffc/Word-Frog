import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { ConfirmModal } from '@/components/game/confirm-modal';
import { GameHeader } from '@/components/game/game-header';
import { GameKeyboard } from '@/components/game/game-keyboard';
import { NameModal } from '@/components/game/name-modal';
import { RulesModal } from '@/components/game/rules-modal';
import { ScoreBreakdown } from '@/components/game/score-breakdown';
import { StatsModal } from '@/components/game/stats-modal';
import { ToastBanner, type ToastMessage, type ToastTone } from '@/components/game/toast';
import { UsedWordsBar } from '@/components/game/used-words-bar';
import { WordBoard } from '@/components/game/word-board';
import { MoreGamesPromo } from '@/components/game/more-games-promo';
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
  clearDailyProgress,
  loadDailyCompletion,
  loadDailyProgress,
  loadPlayerStats,
  recordDailySolveStats,
  saveDailyCompletion,
  saveDailyProgress,
  type ComputedPlayerStats,
  type DailyCompletionSummary,
} from '@/constants/game-storage';
import {
  buildShareText,
  calculateScoreDetails,
  formatElapsedTime,
  getTimeUntilLocalMidnight,
  isNewerVersion,
} from '@/constants/game-utils';
import { hapticError, hapticHop, hapticKeyPress, hapticWin } from '@/constants/haptics';
import {
  clearActivePlayerName,
  generateAlphanumericSuffix,
  getActivePlayerName,
  getCleanName,
  hasIdentitySolvedDate,
  isSamePlayerIdentity,
  markIdentitySolvedDate,
  PROFANITY_ERROR_MESSAGE,
  resolvePlayerName,
  saveActivePlayerName,
  validatePlayerName,
} from '@/constants/player-identity';
import { ROUTE_SEO } from '@/constants/seo';
import { MAX_CONTENT_WIDTH } from '@/constants/theme';
import { CURRENT_VERSION } from '@/constants/version';
import { checkForNewerWebBuild, triggerGuardedWebReload } from '@/constants/web-freshness';
import { useAppTheme } from '@/hooks/theme-context';
import { useSafeInsets } from '@/hooks/use-safe-insets';

const HOME_SEO = <SeoHead {...ROUTE_SEO.home} />;
const UPDATE_CHECK_THROTTLE_MS = 5 * 60 * 1000;
const WORD_FETCH_TIMEOUT_MS = 10000;

const EMPTY_STATS: ComputedPlayerStats = {
  gamesPlayed: 0,
  currentStreak: 0,
  bestStreak: 0,
  averageTurns: 0,
  bestScore: null,
  noHintRate: 0,
  turnDistribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6+': 0 },
};

export const getLocalDateString = () => new Date().toLocaleDateString('en-CA');

export const getWordOfTheDay = async (localDate: string = getLocalDateString()) => {
  const API_URL = 'https://wordfrogwordoftheday.superjeffc.com';
  const endpoint = `/getword?date=${localDate}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), WORD_FETCH_TIMEOUT_MS) : null;

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...(controller ? { signal: controller.signal } : {}),
      ...(Platform.OS === 'web' ? { cache: 'no-store' as RequestCache } : {}),
    });

    if (!response.ok) {
      throw new Error(`Server responded with status: ${response.status}`);
    }

    const json = await response.json();
    return json.word.toUpperCase();
  } catch (error) {
    console.error('Error fetching word of the day:', error);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
};

export default function App() {
  const { palette } = useAppTheme();
  const insets = useSafeInsets();

  const [TARGET_WORD, setTargetWord] = useState('');
  const [appIsReady, setAppIsReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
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
  const [showRules, setShowRules] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [leaderboardName, setLeaderboardName] = useState('');
  const [leaderboardNameError, setLeaderboardNameError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [hintCount, setHintCount] = useState(0);
  const [hintedLettersCount, setHintedLettersCount] = useState(0);
  const [savedName, setSavedName] = useState('');
  const [alreadySolved, setAlreadySolved] = useState(false);
  const [solvedSummary, setSolvedSummary] = useState<DailyCompletionSummary | null>(null);
  const [playerStats, setPlayerStats] = useState<ComputedPlayerStats>(EMPTY_STATS);
  const [showNameModal, setShowNameModal] = useState(false);
  const [rejectedWord, setRejectedWord] = useState<string | null>(null);
  const [requestedWords, setRequestedWords] = useState<string[]>([]);
  const [showWordRequestModal, setShowWordRequestModal] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [puzzleResetKey, setPuzzleResetKey] = useState(0);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [updateVersion, setUpdateVersion] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState(() => getTimeUntilLocalMidnight());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    icon?: 'lightbulb' | 'alert-triangle' | 'user';
    onConfirm: () => void;
  } | null>(null);

  const isMountedRef = useRef(true);
  const hasInitializedRef = useRef(false);
  const loadedDateRef = useRef<string | null>(null);
  const inFlightDateRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef(0);
  const solvedCheckIdRef = useRef(0);
  const lastUpdateCheckAtRef = useRef(0);
  const showRulesRef = useRef(false);
  const savedNameRef = useRef('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    showRulesRef.current = showRules;
  }, [showRules]);

  useEffect(() => {
    savedNameRef.current = savedName;
  }, [savedName]);

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setToast(null);
      }
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const refreshStats = useCallback(async (name: string, dateStr?: string) => {
    const today = dateStr || loadedDateRef.current || getLocalDateString();
    const stats = await loadPlayerStats(name, today);
    if (isMountedRef.current) {
      setPlayerStats(stats);
    }
  }, []);

  // Check if the puzzle for targetDate is already solved by this exact player identity
  const checkIfAlreadySolved = useCallback(async (nameToCheck: string, targetDate?: string) => {
    const checkId = ++solvedCheckIdRef.current;
    const dateToCheck = targetDate || loadedDateRef.current || getLocalDateString();

    if (!nameToCheck || !nameToCheck.trim()) {
      setAlreadySolved(false);
      setSolvedSummary(null);
      return;
    }

    // 1. Check local per-identity solved status first
    try {
      const solvedLocally = await hasIdentitySolvedDate(nameToCheck, dateToCheck);
      if (!isMountedRef.current || solvedCheckIdRef.current !== checkId) return;
      if (solvedLocally) {
        const summary = await loadDailyCompletion(nameToCheck, dateToCheck);
        if (!isMountedRef.current || solvedCheckIdRef.current !== checkId) return;
        setSolvedSummary(summary);
        setAlreadySolved(true);
        return;
      }
      setAlreadySolved(false);
      setSolvedSummary(null);
    } catch (e) {
      console.error('Error checking local solved status:', e);
    }

    // 2. Non-blocking background verification against server using exact identity (name + tag)
    (async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch(
          `https://wordfrogleaderboard.superjeffc.com/leaderboard?date=${dateToCheck}&v=2`,
          { signal: controller.signal }
        );

        if (!response.ok) return;
        const json = await response.json();
        const players = json.players || (Array.isArray(json) ? json : []);

        const found = players.some((player: any) => {
          if (!player.username) return false;
          return isSamePlayerIdentity(player.username, nameToCheck);
        });

        if (
          found &&
          isMountedRef.current &&
          solvedCheckIdRef.current === checkId &&
          (!loadedDateRef.current || loadedDateRef.current === dateToCheck)
        ) {
          await markIdentitySolvedDate(nameToCheck, dateToCheck);
          const summary = await loadDailyCompletion(nameToCheck, dateToCheck);
          if (
            isMountedRef.current &&
            solvedCheckIdRef.current === checkId &&
            (!loadedDateRef.current || loadedDateRef.current === dateToCheck)
          ) {
            setSolvedSummary(summary);
            setAlreadySolved(true);
          }
        }
      } catch {
        // Silently ignore background fetch errors
      } finally {
        clearTimeout(timeoutId);
      }
    })();
  }, []);

  const loadDailyPuzzle = useCallback(
    async (targetDate: string, { isInitial }: { isInitial: boolean }) => {
      const requestId = ++loadRequestIdRef.current;
      inFlightDateRef.current = targetDate;

      try {
        const [word, saved, savedProgress] = await Promise.all([
          getWordOfTheDay(targetDate),
          getActivePlayerName(),
          loadDailyProgress(targetDate),
        ]);
        if (!isMountedRef.current || loadRequestIdRef.current !== requestId) return;

        if (!word) {
          if (isInitial && !loadedDateRef.current) {
            setLoadError(true);
          }
          // Keep current puzzle state on rollover network failure so next focus/resume retries
          return;
        }

        const solvedLocally = saved ? await hasIdentitySolvedDate(saved, targetDate) : false;
        const localCompletion = solvedLocally
          ? await loadDailyCompletion(saved, targetDate)
          : null;
        if (!isMountedRef.current || loadRequestIdRef.current !== requestId) return;

        setLoadError(false);
        loadedDateRef.current = targetDate;
        setShakeTrigger(0);
        setPuzzleResetKey((prev) => prev + 1);

        const canRestoreProgress =
          !solvedLocally &&
          savedProgress &&
          savedProgress.targetWord === word &&
          savedProgress.revealedPrefix.startsWith(word[0]);

        const now = new Date();

        if (canRestoreProgress) {
          setTargetWord(word);
          setRevealedPrefix(savedProgress.revealedPrefix);
          setRevealedBeforeWin(savedProgress.revealedPrefix.length);
          setUserInput('');
          setUsedWords(savedProgress.usedWords);
          setTurnCount(savedProgress.turnCount);
          setHintCount(savedProgress.hintCount);
          setHintedLettersCount(savedProgress.hintedLettersCount);
          setRequestedWords(savedProgress.requestedWords || []);
          setEndTime(null);
          setIsGameOver(false);
          setIsValidating(false);
          setIsSubmitting(false);
          setHasSubmitted(false);
          setLeaderboardNameError(null);
          setSubmissionId(null);
          setRejectedWord(null);
          setShowWordRequestModal(false);
          setMessage(
            savedProgress.usedWords.length > 0
              ? `Welcome back! Prefix: "${savedProgress.revealedPrefix}"`
              : `${word.length} letters. Starts with "${word[0]}"`
          );
          setMessageTone('neutral');
          setStartTime(savedProgress.startedAtMs ? new Date(savedProgress.startedAtMs) : now);
          setCurrentTime(now);
        } else {
          if (savedProgress && savedProgress.date !== targetDate) {
            clearDailyProgress();
          }
          setTargetWord(word);
          setRevealedPrefix(word[0]);
          setRevealedBeforeWin(1);
          setUserInput('');
          setUsedWords([]);
          setTurnCount(0);
          setEndTime(null);
          setIsGameOver(false);
          setIsValidating(false);
          setIsSubmitting(false);
          setHasSubmitted(false);
          setLeaderboardNameError(null);
          setSubmissionId(null);
          setHintCount(0);
          setHintedLettersCount(0);
          setRejectedWord(null);
          setRequestedWords([]);
          setShowWordRequestModal(false);
          setMessage(`${word.length} letters. Starts with "${word[0]}"`);
          setMessageTone('neutral');
        }

        if (saved) {
          savedNameRef.current = saved;
          setSavedName(saved);
          setLeaderboardName(getCleanName(saved));
          if (!canRestoreProgress) {
            setStartTime(now);
            setCurrentTime(now);
          }
          setAlreadySolved(solvedLocally);
          setSolvedSummary(localCompletion);
          await Promise.all([
            checkIfAlreadySolved(saved, targetDate),
            refreshStats(saved, targetDate),
          ]);
        } else {
          savedNameRef.current = '';
          setSavedName('');
          setLeaderboardName('');
          setAlreadySolved(false);
          setSolvedSummary(null);
          if (isInitial && !canRestoreProgress) {
            setShowRules(true);
            setStartTime(null);
          } else if (!canRestoreProgress && !showRulesRef.current) {
            setStartTime(now);
            setCurrentTime(now);
          } else if (!canRestoreProgress) {
            setStartTime(null);
          }
          await Promise.all([
            checkIfAlreadySolved('', targetDate),
            refreshStats('', targetDate),
          ]);
        }
      } catch (err) {
        console.error('Initialization error:', err);
        if (isInitial && !loadedDateRef.current && isMountedRef.current) {
          setLoadError(true);
        }
      } finally {
        if (inFlightDateRef.current === targetDate && loadRequestIdRef.current === requestId) {
          inFlightDateRef.current = null;
        }
        if (isMountedRef.current && loadRequestIdRef.current === requestId) {
          setAppIsReady(true);
        }
      }
    },
    [checkIfAlreadySolved, refreshStats]
  );

  const syncStoredPlayerName = useCallback(async () => {
    const activeDate = loadedDateRef.current;
    if (!activeDate) return;

    try {
      const stored = await getActivePlayerName();
      if (!isMountedRef.current || loadedDateRef.current !== activeDate) return;

      if (stored !== savedNameRef.current) {
        savedNameRef.current = stored;
        setSavedName(stored);
        setLeaderboardName(stored ? getCleanName(stored) : '');
        await Promise.all([
          checkIfAlreadySolved(stored, activeDate),
          refreshStats(stored, activeDate),
        ]);
      }
    } catch (e) {
      console.error('Error syncing stored name:', e);
    }
  }, [checkIfAlreadySolved, refreshStats]);

  const fetchAvailableUpdate = useCallback(
    async ({ allowAutoReload = false, force = false } = {}): Promise<string | null> => {
      const nowMs = Date.now();
      if (!force && nowMs - lastUpdateCheckAtRef.current < UPDATE_CHECK_THROTTLE_MS) {
        return null;
      }
      lastUpdateCheckAtRef.current = nowMs;

      let detectedUpdate: string | null = null;

      // 1. On web/PWA, compare live `/` Expo script bundle hashes against the running page
      //    so long-lived suspended PWAs detect new deploys immediately even without a manual reload.
      if (Platform.OS === 'web') {
        const newerBuildSig = await checkForNewerWebBuild();
        if (newerBuildSig) {
          if (allowAutoReload && triggerGuardedWebReload(newerBuildSig)) {
            return null;
          }
          detectedUpdate = 'new';
        }
      }

      // 2. Check version.json (web checks webVersion ?? version; native checks Play Store version)
      const VERSION_CHECK_URL = 'https://wordfrog.superjeffc.com/version.json';
      try {
        const response = await fetch(`${VERSION_CHECK_URL}?t=${Date.now()}`, {
          method: 'GET',
          ...(Platform.OS === 'web' ? { cache: 'no-store' as RequestCache } : {}),
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
          },
        });

        if (response.ok) {
          const data = await response.json();
          const remoteVersion =
            Platform.OS === 'web'
              ? String(data?.webVersion || data?.version || '')
              : String(data?.version || '');

          if (remoteVersion && isNewerVersion(remoteVersion, CURRENT_VERSION)) {
            if (allowAutoReload && triggerGuardedWebReload(`v:${remoteVersion}`)) {
              return null;
            }
            detectedUpdate = remoteVersion;
          }
        }
      } catch (error) {
        console.error('Version check failed:', error);
      }

      return detectedUpdate;
    },
    []
  );

  const applyDetectedUpdate = useCallback((nextUpdate: string | null) => {
    if (!nextUpdate || !isMountedRef.current) return;
    setUpdateVersion((prev) => (nextUpdate === 'new' ? prev || 'new' : nextUpdate));
  }, []);

  const checkAndRefreshForNewDay = useCallback(() => {
    const today = getLocalDateString();
    if (loadedDateRef.current === today) {
      syncStoredPlayerName();
      fetchAvailableUpdate({ allowAutoReload: false, force: false }).then(applyDetectedUpdate);
      return;
    }
    if (inFlightDateRef.current === today) {
      return;
    }
    const isInitial = !hasInitializedRef.current;
    const isDayRollover = loadedDateRef.current !== null && loadedDateRef.current !== today;
    hasInitializedRef.current = true;
    if (isDayRollover) {
      fetchAvailableUpdate({ allowAutoReload: true, force: true }).then(applyDetectedUpdate);
    }
    loadDailyPuzzle(today, { isInitial });
  }, [applyDetectedUpdate, fetchAvailableUpdate, loadDailyPuzzle, syncStoredPlayerName]);

  const handleRetryLoad = () => {
    setLoadError(false);
    setAppIsReady(false);
    const today = getLocalDateString();
    loadDailyPuzzle(today, { isInitial: true });
  };

  // Persist active in-progress run so reloads don't lose progress or reset turns
  useEffect(() => {
    const activeDate = loadedDateRef.current;
    if (!activeDate || !TARGET_WORD || isGameOver || alreadySolved) return;
    if (turnCount === 0 && hintCount === 0 && usedWords.length === 0) return;

    saveDailyProgress({
      date: activeDate,
      targetWord: TARGET_WORD,
      revealedPrefix,
      usedWords,
      turnCount,
      hintCount,
      hintedLettersCount,
      startedAtMs: startTime ? startTime.getTime() : null,
      requestedWords,
    });
  }, [
    TARGET_WORD,
    revealedPrefix,
    usedWords,
    turnCount,
    hintCount,
    hintedLettersCount,
    startTime,
    requestedWords,
    isGameOver,
    alreadySolved,
  ]);

  // Initial mount effect: Tracks mount lifecycle and checks for app updates once (semver-safe)
  useEffect(() => {
    isMountedRef.current = true;
    let active = true;

    fetchAvailableUpdate({ allowAutoReload: false, force: true }).then((nextUpdate) => {
      if (active) {
        applyDetectedUpdate(nextUpdate);
      }
    });

    return () => {
      active = false;
      isMountedRef.current = false;
      inFlightDateRef.current = null;
      if (!loadedDateRef.current) {
        hasInitializedRef.current = false;
      }
    };
  }, [applyDetectedUpdate, fetchAvailableUpdate]);

  // Load today's puzzle on first focus and refresh when returning across a daily reset
  useFocusEffect(
    useCallback(() => {
      checkAndRefreshForNewDay();

      if (Platform.OS === 'web') {
        const handleVisibilityOrFocus = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            checkAndRefreshForNewDay();
          }
        };

        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('pageshow', handleVisibilityOrFocus);
          window.addEventListener('focus', handleVisibilityOrFocus);
          window.addEventListener('online', handleVisibilityOrFocus);
        }

        return () => {
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
          }
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('pageshow', handleVisibilityOrFocus);
            window.removeEventListener('focus', handleVisibilityOrFocus);
            window.removeEventListener('online', handleVisibilityOrFocus);
          }
        };
      }

      const subscription = AppState.addEventListener('change', (nextAppState) => {
        if (nextAppState === 'active') {
          checkAndRefreshForNewDay();
        }
      });

      return () => {
        subscription.remove();
      };
    }, [checkAndRefreshForNewDay])
  );

  // Tick game clock while active
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;

    if (startTime && !isGameOver && !alreadySolved) {
      interval = setInterval(() => {
        setCurrentTime(new Date());
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [startTime, isGameOver, alreadySolved]);

  // Tick midnight countdown on Already Solved / Win screen
  useEffect(() => {
    if (!alreadySolved && !isGameOver) return;
    const timer = setInterval(() => {
      setCountdownText(getTimeUntilLocalMidnight());
    }, 1000);
    return () => clearInterval(timer);
  }, [alreadySolved, isGameOver]);

  const handleNotYou = () => {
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
        setAlreadySolved(false);
        setSolvedSummary(null);
        await refreshStats('');
      },
    });
  };

  const handleSetupName = () => {
    setShowNameModal(true);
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
    savedNameRef.current = resolved.finalName;
    setSavedName(resolved.finalName);
    setLeaderboardName(resolved.baseName);
    setLeaderboardNameError(null);
    setShowNameModal(false);
    const activeDate = loadedDateRef.current || getLocalDateString();
    await Promise.all([
      checkIfAlreadySolved(resolved.finalName, activeDate),
      refreshStats(resolved.finalName, activeDate),
    ]);
    return null;
  };

  const getElapsedSeconds = (finalEndTime: Date | null = endTime): number => {
    if (!startTime || alreadySolved) return 0;
    const endMs =
      isGameOver && finalEndTime ? finalEndTime.getTime() : currentTime.getTime();
    return Math.max(0, (endMs - startTime.getTime()) / 1000);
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

  const handleCloseRules = () => {
    setShowRules(false);
    if (!startTime && !isGameOver && !alreadySolved) {
      const now = new Date();
      setStartTime(now);
      setCurrentTime(now);
    }
  };

  const getScoreInfo = (
    finalTurnCount = turnCount,
    finalHintCount = hintCount,
    finalEndTime: Date | null = endTime
  ) => {
    const start = startTime || new Date();
    const end = finalEndTime || endTime || new Date();
    const seconds = Math.max(0, (end.getTime() - start.getTime()) / 1000);
    return calculateScoreDetails(TARGET_WORD.length || 1, finalTurnCount, finalHintCount, seconds);
  };

  const autoSubmitWithSavedName = async (
    name: string,
    finalScore: string | number,
    id: string,
    submitDate?: string,
    stats?: { turns: number; elapsedSeconds: number; hints: number }
  ) => {
    const localDate = submitDate || loadedDateRef.current || getLocalDateString();
    setIsSubmitting(true);
    try {
      let currentName = name;
      if (!currentName.includes('#')) {
        currentName = `${getCleanName(name)}#${generateAlphanumericSuffix()}`;
      }

      const statsPayload = stats
        ? {
            turns: stats.turns,
            elapsed_seconds: stats.elapsedSeconds,
            hints: stats.hints,
          }
        : {};

      let response = await fetch('https://wordfrogleaderboard.superjeffc.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentName,
          score: Number(finalScore),
          date: localDate,
          uuid: id,
          ...statsPayload,
        }),
      });

      let result = await response.json();
      let attempts = 0;

      while (
        (response.status === 409 ||
          (response.status === 400 && result.error === 'Submission failed')) &&
        attempts < 3
      ) {
        attempts++;
        const parts = currentName.split('#');
        const baseName = parts[0];
        const newSuffix = generateAlphanumericSuffix();
        currentName = `${baseName}#${newSuffix}`;

        response = await fetch('https://wordfrogleaderboard.superjeffc.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: currentName,
            score: Number(finalScore),
            date: localDate,
            uuid: id,
            ...statsPayload,
          }),
        });
        result = await response.json();
      }

      if (!isMountedRef.current || (loadedDateRef.current && loadedDateRef.current !== localDate)) {
        return;
      }

      if (
        response.status === 400 &&
        (result.code === 'PROFANITY_NOT_ALLOWED' || result.error === 'Invalid name')
      ) {
        const msg = result.error || PROFANITY_ERROR_MESSAGE;
        showToast(msg, 'warning');
        setLeaderboardNameError(msg);
        setHasSubmitted(false);
        savedNameRef.current = '';
        setSavedName('');
        setLeaderboardName('');
        await clearActivePlayerName();
        autoSubmitScore(finalScore, id, localDate, stats);
      } else if (
        response.status === 409 ||
        (response.status === 400 && result.error === 'Submission failed')
      ) {
        showToast('Saved name was already used today — enter a new name.', 'warning');
        setHasSubmitted(false);
        savedNameRef.current = '';
        setSavedName('');
        setLeaderboardName('');
        await clearActivePlayerName();
      } else if (response.ok) {
        setHasSubmitted(true);
        await markIdentitySolvedDate(currentName, localDate);
        if (currentName !== name) {
          await saveActivePlayerName(currentName);
          savedNameRef.current = currentName;
          setSavedName(currentName);
          setLeaderboardName(getCleanName(currentName));
        }
      } else {
        throw new Error(result.error || 'Submission failed');
      }
    } catch {
      if (isMountedRef.current && (!loadedDateRef.current || loadedDateRef.current === localDate)) {
        showToast('Could not auto-submit score to the leaderboard.', 'error');
      }
    } finally {
      if (isMountedRef.current && (!loadedDateRef.current || loadedDateRef.current === localDate)) {
        setIsSubmitting(false);
      }
    }
  };

  const submitToLeaderboard = async () => {
    setLeaderboardNameError(null);
    const validation = validatePlayerName(leaderboardName);
    if (!validation.ok) {
      hapticError();
      const msg =
        validation.reason === 'empty'
          ? 'Please enter a name for the leaderboard.'
          : validation.message;
      setLeaderboardNameError(msg);
      showToast(msg, 'warning');
      return;
    }

    const resolved = await resolvePlayerName(leaderboardName);
    if (!resolved) {
      hapticError();
      const msg = 'Please enter a name for the leaderboard.';
      setLeaderboardNameError(msg);
      showToast(msg, 'warning');
      return;
    }

    const { baseName } = resolved;
    let { suffix, finalName } = resolved;
    const localDate = loadedDateRef.current || getLocalDateString();

    setIsSubmitting(true);
    try {
      const scoreDetails = getScoreInfo();
      const elapsedSec = Math.round(getElapsedSeconds());

      let attempts = 0;
      let response = await fetch('https://wordfrogleaderboard.superjeffc.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: finalName,
          score: Number(scoreDetails.scoreRaw),
          date: localDate,
          uuid: submissionId ?? null,
          turns: turnCount,
          elapsed_seconds: elapsedSec,
          hints: hintCount,
        }),
      });

      let result = await response.json();

      while (
        (response.status === 409 ||
          (response.status === 400 && result.error === 'Submission failed')) &&
        attempts < 3
      ) {
        attempts++;
        suffix = generateAlphanumericSuffix();
        finalName = `${baseName}#${suffix}`;

        response = await fetch('https://wordfrogleaderboard.superjeffc.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: finalName,
            score: Number(scoreDetails.scoreRaw),
            date: localDate,
            uuid: submissionId ?? null,
            turns: turnCount,
            elapsed_seconds: elapsedSec,
            hints: hintCount,
          }),
        });
        result = await response.json();
      }

      if (!isMountedRef.current || (loadedDateRef.current && loadedDateRef.current !== localDate)) {
        return;
      }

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
        await markIdentitySolvedDate(finalName, localDate);
        const summary: DailyCompletionSummary = {
          date: localDate,
          word: TARGET_WORD,
          turnCount,
          hintCount,
          revealedBeforeWin,
          elapsedSeconds: Math.floor(getElapsedSeconds()),
          score: scoreDetails.score,
          scoreDisplay: scoreDetails.scoreDisplay,
        };
        await saveDailyCompletion(finalName, summary);
        await recordDailySolveStats(finalName, {
          date: localDate,
          turnCount,
          hintCount,
          score: scoreDetails.score,
          wordLength: TARGET_WORD.length,
        });
        savedNameRef.current = finalName;
        setSavedName(finalName);
        setLeaderboardName(baseName);
        setSolvedSummary(summary);
        await refreshStats(finalName, localDate);
        showToast('Score submitted to the leaderboard!', 'success');
      } else {
        throw new Error(result.error || 'Submission failed');
      }
    } catch {
      if (isMountedRef.current && (!loadedDateRef.current || loadedDateRef.current === localDate)) {
        showToast('Could not connect to the leaderboard.', 'error');
      }
    } finally {
      if (isMountedRef.current && (!loadedDateRef.current || loadedDateRef.current === localDate)) {
        setIsSubmitting(false);
      }
    }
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
      message:
        'This reveals the next letter immediately, but applies a score penalty so you will rank below players who solved without hints.',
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

  const getShareString = (overrideSummary?: DailyCompletionSummary | null) => {
    const today = loadedDateRef.current || getLocalDateString();
    if (overrideSummary) {
      return buildShareText({
        mode: 'daily',
        date: overrideSummary.date,
        wordLength: overrideSummary.word.length,
        revealedBeforeWin: overrideSummary.revealedBeforeWin,
        turnCount: overrideSummary.turnCount,
        hintCount: overrideSummary.hintCount,
        elapsedSeconds: overrideSummary.elapsedSeconds,
        scoreDisplay: overrideSummary.scoreDisplay,
      });
    }
    const scoreInfo = getScoreInfo();
    return buildShareText({
      mode: 'daily',
      date: today,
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
    showToast('Score card copied to clipboard!', 'success');
  };

  const handleShare = async (overrideSummary?: DailyCompletionSummary | null) => {
    const shareText = getShareString(overrideSummary);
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

  const autoSubmitScore = async (
    finalScore: string | number,
    id: string,
    submitDate?: string,
    stats?: { turns: number; elapsedSeconds: number; hints: number }
  ) => {
    try {
      const localDate = submitDate || loadedDateRef.current || getLocalDateString();
      await fetch('https://wordfrogleaderboard.superjeffc.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: id,
          score: Number(finalScore),
          date: localDate,
          uuid: id,
          ...(stats
            ? {
                turns: stats.turns,
                elapsed_seconds: stats.elapsedSeconds,
                hints: stats.hints,
              }
            : {}),
        }),
      });
    } catch (error) {
      console.error('Auto-submission failed', error);
    }
  };

  async function handleSubmit() {
    if (isGameOver || isValidating || !TARGET_WORD) return;
    const submitPuzzleDate = loadedDateRef.current || getLocalDateString();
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
        if (
          !isMountedRef.current ||
          (loadedDateRef.current && loadedDateRef.current !== submitPuzzleDate)
        ) {
          return;
        }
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
        if (
          !isMountedRef.current ||
          (loadedDateRef.current && loadedDateRef.current !== submitPuzzleDate)
        ) {
          return;
        }
        console.error('Failed to validate word:', error);
        hapticError();
        setMessage('Connection error. Could not verify word.');
        setMessageTone('warning');
        setIsValidating(false);
        return;
      }
    }
    setIsValidating(false);

    const nextTurns = turnCount + 1;
    setTurnCount(nextTurns);
    setUsedWords((prev) => [guess, ...prev]);

    if (guess === TARGET_WORD) {
      const now = new Date();
      const newId = Crypto.randomUUID();
      const preWinRevealed = revealedPrefix.length;
      const elapsedSec = startTime
        ? Math.max(0, Math.floor((now.getTime() - startTime.getTime()) / 1000))
        : 0;
      const scoreInfo = getScoreInfo(nextTurns, hintCount, now);

      hapticWin();
      setSubmissionId(newId);
      setRevealedBeforeWin(preWinRevealed);
      setRevealedPrefix(TARGET_WORD);
      setEndTime(now);
      setIsGameOver(true);
      setHintedLettersCount(0);

      const summary: DailyCompletionSummary = {
        date: submitPuzzleDate,
        word: TARGET_WORD,
        turnCount: nextTurns,
        hintCount,
        revealedBeforeWin: preWinRevealed,
        elapsedSeconds: elapsedSec,
        score: scoreInfo.score,
        scoreDisplay: scoreInfo.scoreDisplay,
      };
      setSolvedSummary(summary);

      // Clear in-progress state and record local completion & stats
      clearDailyProgress();
      saveDailyCompletion(savedName, summary);
      recordDailySolveStats(savedName, {
        date: submitPuzzleDate,
        turnCount: nextTurns,
        hintCount,
        score: scoreInfo.score,
        wordLength: TARGET_WORD.length,
      }).then(() => refreshStats(savedName, submitPuzzleDate));

      const submitStats = {
        turns: nextTurns,
        elapsedSeconds: elapsedSec,
        hints: hintCount,
      };

      if (savedName && validatePlayerName(savedName).ok) {
        try {
          await markIdentitySolvedDate(savedName, submitPuzzleDate);
        } catch (err) {
          console.error('Error saving solved date:', err);
        }
        autoSubmitWithSavedName(savedName, scoreInfo.scoreRaw, newId, submitPuzzleDate, submitStats);
      } else {
        if (savedName) {
          await clearActivePlayerName();
          savedNameRef.current = '';
          setSavedName('');
          setLeaderboardName('');
          const msg = 'Your saved name is not allowed. Please choose another.';
          setLeaderboardNameError(msg);
          showToast(msg, 'warning');
        }
        autoSubmitScore(scoreInfo.scoreRaw, newId, submitPuzzleDate, submitStats);
      }

      setMessage('BULLSEYE!\n\nCome back tomorrow for another word!');
      setMessageTone('win');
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
    if (isGameOver || isValidating || alreadySolved) return;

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

  // Web physical keyboard listener (respects Cmd/Ctrl/Alt browser shortcuts!)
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
        alreadySolved ||
        showWordRequestModal ||
        showNameModal ||
        showRules ||
        showStats ||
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
    return () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('keydown', handleKeyDown);
      }
    };
  });

  const openDefinition = (wordOverride?: string) => {
    const word = (wordOverride || TARGET_WORD).toLowerCase();
    if (!word) return;
    const url = `https://www.google.com/search?q=define+${word}`;

    Linking.canOpenURL(url).then((supported) => {
      if (supported) {
        Linking.openURL(url);
      } else {
        showToast('Could not open definition link.', 'error');
      }
    });
  };

  const handleUpdateAction = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
      return;
    }
    Linking.openURL('https://play.google.com/store/apps/details?id=com.jeffreychan.wordfrog').catch(
      () => {}
    );
  };

  if (!appIsReady) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: palette.pageBg, paddingTop: insets.top },
        ]}
      >
        {HOME_SEO}
        <ActivityIndicator size="large" color={palette.accent} />
        <Text style={[styles.loadingText, { color: palette.accentText }]}>Loading...</Text>
      </View>
    );
  }

  const currentScoreInfo = getScoreInfo();
  const elapsedSecondsDisplay = Math.floor(getElapsedSeconds());
  const displayWordForAlreadySolved = solvedSummary?.word || TARGET_WORD;
  const showKeyboard = !loadError && !alreadySolved && !isGameOver;
  const showDailyEnd = !loadError && (alreadySolved || isGameOver);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.pageBg, paddingTop: insets.top },
      ]}
    >
      {HOME_SEO}

      {updateVersion ? (
        <View
          style={[
            styles.updateBanner,
            { backgroundColor: palette.infoBg, borderBottomColor: palette.infoBorder },
          ]}
        >
          <View style={styles.updateBannerInner}>
            <Text style={[styles.updateText, { color: palette.infoText }]}>
              {updateVersion === 'new'
                ? 'New version available'
                : `Update available (v${updateVersion})`}
            </Text>
            <View style={styles.updateActions}>
              <TouchableOpacity
                style={[styles.updateBtn, { backgroundColor: palette.infoColor }]}
                onPress={handleUpdateAction}
                accessibilityRole="button"
              >
                <Text style={styles.updateBtnText}>
                  {Platform.OS === 'web' ? 'Refresh' : 'Update'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setUpdateVersion(null)}
                style={styles.updateDismiss}
                accessibilityRole="button"
                accessibilityLabel="Dismiss update notice"
              >
                <AppIcon name="x" size={16} color={palette.infoText} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      <GameHeader
        savedName={savedName}
        onOpenRules={() => setShowRules(true)}
        onOpenStats={() => setShowStats(true)}
        onSetupName={handleSetupName}
        onChangeName={handleNotYou}
        streakCount={playerStats.currentStreak}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          showKeyboard && styles.scrollContentPlaying,
          showDailyEnd && styles.scrollContentEnded,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.contentColumn}>
          <View style={[styles.header, showDailyEnd && styles.headerEnded]}>
            <Text style={[styles.title, { color: palette.titleText }]}>WORD FROG</Text>
            {!loadError ? (
              <Text style={[styles.stats, { color: palette.accentText }]}>
                {alreadySolved
                  ? 'Solved for today!'
                  : `Turn: ${isGameOver ? turnCount : turnCount + 1} | ${formatElapsedTime(
                      elapsedSecondsDisplay,
                      'long'
                    )}`}
              </Text>
            ) : null}
          </View>

          {loadError ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceBg, borderColor: palette.surfaceBorder },
              ]}
              testID="daily-load-error"
            >
              <AppIcon name="wifi-off" size={40} color={palette.textMuted} />
              <Text style={[styles.errorCardTitle, { color: palette.textPrimary }]}>
                Could not load today&apos;s puzzle
              </Text>
              <Text style={[styles.errorCardBody, { color: palette.textSecondary }]}>
                Check your internet connection and try again.
              </Text>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                onPress={handleRetryLoad}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>TRY AGAIN</Text>
              </TouchableOpacity>
            </View>
          ) : alreadySolved ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surfaceBg, borderColor: palette.accentSoftBorder },
              ]}
            >
              <Image
                source={require('../../assets/images/froghead.webp')}
                style={styles.alreadySolvedMascot}
              />
              <Text style={[styles.alreadySolvedText, { color: palette.titleText }]}>
                {"You have already solved today's puzzle!"}
              </Text>

              {displayWordForAlreadySolved ? (
                <View
                  style={[
                    styles.solvedWordBadge,
                    {
                      backgroundColor: palette.accentSoftBg,
                      borderColor: palette.accentSoftBorder,
                    },
                  ]}
                >
                  <Text style={[styles.solvedWordLabel, { color: palette.textMuted }]}>
                    TODAY&apos;S WORD
                  </Text>
                  <Text style={[styles.solvedWordValue, { color: palette.titleText }]}>
                    {displayWordForAlreadySolved}
                  </Text>
                </View>
              ) : null}

              {solvedSummary ? (
                <ScoreBreakdown
                  turnCount={solvedSummary.turnCount}
                  elapsedSeconds={solvedSummary.elapsedSeconds}
                  scoreDisplay={solvedSummary.scoreDisplay}
                  hintCount={solvedSummary.hintCount}
                  isDaily={true}
                />
              ) : null}

              <View style={styles.solvedActionRow}>
                {displayWordForAlreadySolved ? (
                  <TouchableOpacity
                    style={[
                      styles.secondaryActionBtn,
                      {
                        backgroundColor: palette.accentSoftBg,
                        borderColor: palette.accentSoftBorder,
                      },
                    ]}
                    onPress={() => openDefinition(displayWordForAlreadySolved)}
                    accessibilityRole="button"
                  >
                    <AppIcon name="book-open" size={16} color={palette.accent} />
                    <Text style={[styles.secondaryActionText, { color: palette.accentText }]}>
                      See Definition
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {solvedSummary ? (
                  <TouchableOpacity
                    style={[styles.shareInlineBtn, { backgroundColor: palette.shareBg }]}
                    onPress={() => handleShare(solvedSummary)}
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

              <View
                style={[
                  styles.countdownRow,
                  { backgroundColor: palette.inputBg, borderColor: palette.divider },
                ]}
              >
                <AppIcon name="clock" size={15} color={palette.textMuted} />
                <Text style={[styles.countdownLabel, { color: palette.textSecondary }]}>
                  Next word in{' '}
                  <Text style={[styles.countdownValue, { color: palette.titleText }]}>
                    {countdownText}
                  </Text>
                </Text>
              </View>

              <View style={[styles.continueSection, { borderTopColor: palette.divider }]}>
                <Text style={[styles.continueText, { color: palette.textSecondary }]}>
                  Want to keep playing? Race the 60s Daily Rush or train in Practice!
                </Text>
                <View style={styles.continueButtonsRow}>
                  <TouchableOpacity
                    style={[styles.continuePrimaryBtn, { backgroundColor: palette.accent }]}
                    onPress={() => router.navigate('/rush' as any)}
                    accessibilityRole="button"
                    testID="daily-solved-rush-btn"
                  >
                    <AppIcon name="zap" size={15} color="#ffffff" />
                    <Text style={styles.primaryBtnText}>DAILY RUSH</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.continueSecondaryBtn,
                      {
                        backgroundColor: palette.accentSoftBg,
                        borderColor: palette.accentSoftBorder,
                      },
                    ]}
                    onPress={() => router.navigate('/practice')}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.continueSecondaryText, { color: palette.accentText }]}>
                      PRACTICE
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.gameBody,
                showKeyboard && styles.gameBodyPlaying,
                isGameOver && styles.gameBodyEnded,
              ]}
            >
              <WordBoard
                targetWord={TARGET_WORD}
                revealedPrefix={revealedPrefix}
                hintedLettersCount={hintedLettersCount}
                userInput={userInput}
                isGameOver={isGameOver}
                isWin={isGameOver}
                shakeTrigger={shakeTrigger}
                resetTrigger={puzzleResetKey}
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
                      styles.card,
                      {
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.accentSoftBorder,
                      },
                    ]}
                  >
                    <ScoreBreakdown
                      turnCount={turnCount}
                      elapsedSeconds={elapsedSecondsDisplay}
                      scoreDisplay={currentScoreInfo.scoreDisplay}
                      hintCount={hintCount}
                      isDaily={true}
                    />

                    {!hasSubmitted ? (
                      <View style={styles.submitSection}>
                        <TextInput
                          style={[
                            styles.leaderboardInput,
                            {
                              backgroundColor: palette.inputBg,
                              borderColor: leaderboardNameError
                                ? palette.errorBorder
                                : palette.inputBorder,
                              color: palette.inputText,
                            },
                          ]}
                          placeholder="Enter Name for Leaderboard"
                          placeholderTextColor={palette.inputPlaceholder}
                          value={leaderboardName}
                          onChangeText={(val) => {
                            setLeaderboardName(val.replace(/#/g, ''));
                            if (leaderboardNameError) setLeaderboardNameError(null);
                          }}
                          maxLength={12}
                          onSubmitEditing={submitToLeaderboard}
                        />
                        {leaderboardNameError ? (
                          <Text
                            style={[styles.leaderboardErrorText, { color: palette.errorText }]}
                            testID="leaderboard-name-error"
                            accessibilityRole="alert"
                            accessibilityLiveRegion="polite"
                          >
                            {leaderboardNameError}
                          </Text>
                        ) : null}
                        <TouchableOpacity
                          style={[
                            styles.submitBtn,
                            { backgroundColor: palette.accent },
                            isSubmitting && { opacity: 0.7 },
                          ]}
                          onPress={submitToLeaderboard}
                          disabled={isSubmitting}
                          accessibilityRole="button"
                        >
                          {isSubmitting ? (
                            <ActivityIndicator color="#fff" />
                          ) : (
                            <Text style={styles.primaryBtnText}>SUBMIT SCORE</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.submittedRow}>
                        <AppIcon name="check-circle" size={18} color={palette.successColor} />
                        <Text style={[styles.submittedText, { color: palette.successText }]}>
                          Score Submitted
                        </Text>
                      </View>
                    )}

                    <View style={styles.winActionsRow}>
                      <TouchableOpacity
                        style={[
                          styles.secondaryActionBtn,
                          {
                            backgroundColor: palette.accentSoftBg,
                            borderColor: palette.accentSoftBorder,
                          },
                        ]}
                        onPress={() => openDefinition()}
                        accessibilityRole="button"
                      >
                        <AppIcon name="book-open" size={16} color={palette.accent} />
                        <Text style={[styles.secondaryActionText, { color: palette.accentText }]}>
                          See Definition
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.shareInlineBtn, { backgroundColor: palette.shareBg }]}
                        onPress={() => handleShare()}
                        accessibilityRole="button"
                      >
                        <AppIcon
                          name={copiedRecently ? 'check-circle' : 'share'}
                          size={16}
                          color={palette.shareText}
                        />
                        <Text style={[styles.shareInlineText, { color: palette.shareText }]}>
                          {copiedRecently ? 'COPIED!' : 'SHARE SCORE'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View
                      style={[
                        styles.countdownRow,
                        { backgroundColor: palette.inputBg, borderColor: palette.divider },
                      ]}
                    >
                      <AppIcon name="clock" size={15} color={palette.textMuted} />
                      <Text style={[styles.countdownLabel, { color: palette.textSecondary }]}>
                        Next word in{' '}
                        <Text style={[styles.countdownValue, { color: palette.titleText }]}>
                          {countdownText}
                        </Text>
                      </Text>
                    </View>

                    <View style={[styles.continueSection, { borderTopColor: palette.divider }]}>
                      <Text style={[styles.continueText, { color: palette.textSecondary }]}>
                        {"Solved today's word? Keep leaping in the 60s Daily Rush!"}
                      </Text>
                      <View style={styles.continueButtonsRow}>
                        <TouchableOpacity
                          style={[styles.continuePrimaryBtn, { backgroundColor: palette.accent }]}
                          onPress={() => router.navigate('/rush' as any)}
                          accessibilityRole="button"
                          testID="daily-win-rush-btn"
                        >
                          <AppIcon name="zap" size={15} color="#ffffff" />
                          <Text style={styles.primaryBtnText}>DAILY RUSH</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.continueSecondaryBtn,
                            {
                              backgroundColor: palette.accentSoftBg,
                              borderColor: palette.accentSoftBorder,
                            },
                          ]}
                          onPress={() => router.navigate('/practice')}
                          accessibilityRole="button"
                        >
                          <Text style={[styles.continueSecondaryText, { color: palette.accentText }]}>
                            PRACTICE
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ) : (
                  <>
                    {/* Compact action bar above used words */}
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
                    </View>

                    <UsedWordsBar usedWords={usedWords} />
                  </>
                )}
              </View>
            </View>
          )}

          {showDailyEnd ? (
            <MoreGamesPromo
              onOpenError={(gameName) => showToast(`Could not open ${gameName} link.`, 'error')}
            />
          ) : null}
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
        mode="daily"
        hasStarted={Boolean(startTime) || alreadySolved || isGameOver}
        onClose={handleCloseRules}
      />

      <NameModal
        visible={showNameModal}
        initialName={savedName ? getCleanName(savedName) : ''}
        description="Enter your name to automatically submit and display your scores on the leaderboard."
        onCancel={() => setShowNameModal(false)}
        onSave={handleSaveName}
      />

      <StatsModal
        visible={showStats}
        stats={playerStats}
        playerName={savedName ? getCleanName(savedName) : undefined}
        onClose={() => setShowStats(false)}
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
        mode="daily"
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
  updateBanner: {
    width: '100%',
    borderBottomWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  updateBannerInner: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  updateText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  updateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  updateBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  updateBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  updateDismiss: {
    padding: 4,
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
  scrollContentEnded: {
    paddingBottom: 10,
  },
  gameBody: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 10,
  },
  gameBodyPlaying: {
    paddingTop: 10,
  },
  gameBodyEnded: {
    paddingTop: 4,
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
    marginBottom: 8,
    alignItems: 'center',
  },
  headerEnded: {
    marginTop: 4,
    marginBottom: 4,
  },
  title: {
    fontSize: Platform.OS === 'android' ? 34 : 38,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  stats: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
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
    paddingHorizontal: 16,
  },
  clearBtnText: {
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
  card: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    marginTop: 6,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  errorCardTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 6,
    textAlign: 'center',
  },
  errorCardBody: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 20,
  },
  alreadySolvedMascot: {
    width: 48,
    height: 48,
    resizeMode: 'contain',
    marginBottom: 8,
  },
  alreadySolvedText: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  solvedWordBadge: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  solvedWordLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 2,
  },
  solvedWordValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 3,
  },
  submitSection: {
    width: '100%',
    alignItems: 'center',
  },
  leaderboardInput: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 14,
    fontSize: 17,
    textAlign: 'center',
    marginBottom: 10,
    fontWeight: '700',
  },
  leaderboardErrorText: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: -4,
    marginBottom: 10,
    textAlign: 'center',
  },
  submitBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  submittedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
  submittedText: {
    fontWeight: '800',
    fontSize: 16,
  },
  winActionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginBottom: 10,
  },
  solvedActionRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginBottom: 10,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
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
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  shareInlineText: {
    fontSize: 14,
    fontWeight: '800',
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  countdownLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  countdownValue: {
    fontWeight: '900',
  },
  continueSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    alignItems: 'center',
    width: '100%',
  },
  continueText: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
    fontWeight: '600',
    lineHeight: 18,
  },
  continueButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  continuePrimaryBtn: {
    flex: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  continueSecondaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  continueSecondaryText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  primaryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
