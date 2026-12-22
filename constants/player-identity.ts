import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  containsProfanity,
  INVALID_NAME_ERROR_MESSAGE,
  PROFANITY_ERROR_MESSAGE,
  validateUsername,
  type UsernameValidationResult,
} from './profanity-filter';

export {
  containsProfanity,
  INVALID_NAME_ERROR_MESSAGE,
  PROFANITY_ERROR_MESSAGE,
  validateUsername as validatePlayerName,
  type UsernameValidationResult,
};

export const LAST_FROG_NAME_KEY = 'last_frog_name';
export const FROG_NAME_TAGS_KEY = 'frog_name_tags';
export const SOLVED_DATES_BY_IDENTITY_KEY = 'solved_dates_by_identity';
export const RUSH_DATES_BY_IDENTITY_KEY = 'rush_dates_by_identity';
export const LEGACY_LAST_SOLVED_DATE_KEY = 'last_solved_date';

export type ParsedPlayerIdentity = {
  baseName: string;
  tag: string;
};

export const generateAlphanumericSuffix = (): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let attempt = 0; attempt < 10; attempt++) {
    result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (!containsProfanity(result)) {
      return result;
    }
  }
  return result;
};

export const isValidSuffix = (suffix: string): boolean => {
  return /^[A-Z0-9]{6}$/.test(suffix.trim().toUpperCase());
};

export const parsePlayerIdentity = (rawName: string): ParsedPlayerIdentity => {
  if (!rawName) return { baseName: '', tag: '' };
  const trimmed = rawName.trim();
  if (!trimmed) return { baseName: '', tag: '' };

  if (trimmed.includes('#')) {
    const [rawBase, rawTag = ''] = trimmed.split('#');
    return {
      baseName: rawBase.trim(),
      tag: rawTag.trim().toUpperCase(),
    };
  }

  if (trimmed.length > 6 && /^[A-Z0-9]{6}$/.test(trimmed.slice(-6))) {
    return {
      baseName: trimmed.slice(0, -6).trim(),
      tag: trimmed.slice(-6).trim().toUpperCase(),
    };
  }

  return { baseName: trimmed, tag: '' };
};

export const getCleanName = (rawName: string): string => {
  return parsePlayerIdentity(rawName).baseName;
};

export const getItemTag = (rawName: string): string => {
  return parsePlayerIdentity(rawName).tag;
};

export const getIdentityKey = (rawName: string): string => {
  const { baseName, tag } = parsePlayerIdentity(rawName);
  if (!baseName) return '';
  const normalizedBase = baseName.toLowerCase();
  return tag ? `${normalizedBase}#${tag.toUpperCase()}` : normalizedBase;
};

export const isSamePlayerIdentity = (nameA: string, nameB: string): boolean => {
  const a = parsePlayerIdentity(nameA);
  const b = parsePlayerIdentity(nameB);

  if (!a.baseName || !b.baseName) {
    return false;
  }

  if (a.tag && b.tag) {
    return a.tag === b.tag && a.baseName.toLowerCase() === b.baseName.toLowerCase();
  }

  // A tagged player (e.g. Jeff#ABC123) should never match an untagged or differently-tagged name
  if (a.tag || b.tag) {
    return false;
  }

  return a.baseName.toLowerCase() === b.baseName.toLowerCase();
};

const readJsonRecord = async (key: string): Promise<Record<string, string>> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch (e) {
    console.error(`Error reading ${key}:`, e);
  }
  return {};
};

export const rememberNameTag = async (fullName: string): Promise<void> => {
  const { baseName, tag } = parsePlayerIdentity(fullName);
  if (!baseName || !isValidSuffix(tag)) return;

  const key = baseName.toLowerCase();
  const normalizedTag = tag.toUpperCase();
  const tags = await readJsonRecord(FROG_NAME_TAGS_KEY);
  if (tags[key] === normalizedTag) return;

  tags[key] = normalizedTag;
  await AsyncStorage.setItem(FROG_NAME_TAGS_KEY, JSON.stringify(tags));
};

export const saveActivePlayerName = async (fullName: string): Promise<void> => {
  await AsyncStorage.setItem(LAST_FROG_NAME_KEY, fullName);
  await rememberNameTag(fullName);
};

export const markIdentitySolvedDate = async (name: string, date: string): Promise<void> => {
  const identityKey = getIdentityKey(name);
  if (!identityKey || !date) return;

  const solvedDates = await readJsonRecord(SOLVED_DATES_BY_IDENTITY_KEY);
  if (solvedDates[identityKey] !== date) {
    solvedDates[identityKey] = date;
    await AsyncStorage.setItem(SOLVED_DATES_BY_IDENTITY_KEY, JSON.stringify(solvedDates));
  }
  await rememberNameTag(name);
};

export const migrateLegacyIdentityData = async (activeName?: string | null): Promise<void> => {
  const resolvedActive = activeName !== undefined ? activeName : await AsyncStorage.getItem(LAST_FROG_NAME_KEY);
  if (!resolvedActive) return;

  await rememberNameTag(resolvedActive);

  const legacySolvedDate = await AsyncStorage.getItem(LEGACY_LAST_SOLVED_DATE_KEY);
  if (legacySolvedDate) {
    await markIdentitySolvedDate(resolvedActive, legacySolvedDate);
    await AsyncStorage.removeItem(LEGACY_LAST_SOLVED_DATE_KEY);
  }
};

export const getActivePlayerName = async (): Promise<string> => {
  const active = (await AsyncStorage.getItem(LAST_FROG_NAME_KEY)) || '';
  if (active) {
    await migrateLegacyIdentityData(active);
  }
  return active;
};

export const clearActivePlayerName = async (): Promise<void> => {
  const active = await AsyncStorage.getItem(LAST_FROG_NAME_KEY);
  if (active) {
    await migrateLegacyIdentityData(active);
  }
  await AsyncStorage.removeItem(LAST_FROG_NAME_KEY);
};

export const hasIdentitySolvedDate = async (nameToCheck: string, targetDate: string): Promise<boolean> => {
  const identityKey = getIdentityKey(nameToCheck);
  if (!identityKey || !targetDate) return false;

  const solvedDates = await readJsonRecord(SOLVED_DATES_BY_IDENTITY_KEY);
  if (solvedDates[identityKey] === targetDate) {
    return true;
  }

  // Backward-compatible fallback for pre-migration storage
  const legacySolvedDate = await AsyncStorage.getItem(LEGACY_LAST_SOLVED_DATE_KEY);
  if (legacySolvedDate === targetDate) {
    const activeName = (await AsyncStorage.getItem(LAST_FROG_NAME_KEY)) || '';
    if (activeName && isSamePlayerIdentity(activeName, nameToCheck)) {
      await markIdentitySolvedDate(nameToCheck, targetDate);
      await AsyncStorage.removeItem(LEGACY_LAST_SOLVED_DATE_KEY);
      return true;
    }
  }

  return false;
};

export const markIdentityRushDate = async (name: string, date: string): Promise<void> => {
  const identityKey = getIdentityKey(name);
  if (!identityKey || !date) return;

  const rushDates = await readJsonRecord(RUSH_DATES_BY_IDENTITY_KEY);
  if (rushDates[identityKey] !== date) {
    rushDates[identityKey] = date;
    await AsyncStorage.setItem(RUSH_DATES_BY_IDENTITY_KEY, JSON.stringify(rushDates));
  }
  await rememberNameTag(name);
};

export const hasIdentityRushedDate = async (
  nameToCheck: string,
  targetDate: string
): Promise<boolean> => {
  const identityKey = getIdentityKey(nameToCheck);
  if (!identityKey || !targetDate) return false;

  const rushDates = await readJsonRecord(RUSH_DATES_BY_IDENTITY_KEY);
  return rushDates[identityKey] === targetDate;
};

export const resolvePlayerName = async (
  rawInput: string
): Promise<{ finalName: string; baseName: string; suffix: string } | null> => {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const validation = validateUsername(trimmed);
  if (!validation.ok) return null;

  const { baseName } = validation;
  const tagMatch = trimmed.match(/^.*?#([A-Za-z0-9]{6})$/);
  const explicitSuffix = tagMatch ? tagMatch[1].trim() : '';

  const normalizedKey = baseName.toLowerCase();
  const [storedTags, previousSaved] = await Promise.all([
    readJsonRecord(FROG_NAME_TAGS_KEY),
    AsyncStorage.getItem(LAST_FROG_NAME_KEY),
  ]);

  let resolvedSuffix = '';

  if (explicitSuffix && isValidSuffix(explicitSuffix)) {
    resolvedSuffix = explicitSuffix.toUpperCase();
  } else if (storedTags[normalizedKey] && isValidSuffix(storedTags[normalizedKey])) {
    resolvedSuffix = storedTags[normalizedKey].toUpperCase();
  } else if (previousSaved) {
    const parsedPrev = parsePlayerIdentity(previousSaved);
    if (parsedPrev.baseName.toLowerCase() === normalizedKey && isValidSuffix(parsedPrev.tag)) {
      resolvedSuffix = parsedPrev.tag.toUpperCase();
    }
  }

  if (!resolvedSuffix) {
    resolvedSuffix = generateAlphanumericSuffix();
  }

  return {
    finalName: `${baseName}#${resolvedSuffix}`,
    baseName,
    suffix: resolvedSuffix,
  };
};
