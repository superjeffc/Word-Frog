import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearActivePlayerName,
  FROG_NAME_TAGS_KEY,
  getActivePlayerName,
  getCleanName,
  getIdentityKey,
  getItemTag,
  hasIdentitySolvedDate,
  isSamePlayerIdentity,
  LAST_FROG_NAME_KEY,
  LEGACY_LAST_SOLVED_DATE_KEY,
  markIdentitySolvedDate,
  parsePlayerIdentity,
  PROFANITY_ERROR_MESSAGE,
  resolvePlayerName,
  saveActivePlayerName,
  validatePlayerName,
} from '../player-identity';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

describe('player-identity', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  describe('parsing and identity comparison', () => {
    it('parses modern #TAG, legacy concatenated TAG, and untagged names', () => {
      expect(parsePlayerIdentity('Jeff#ab12cd')).toEqual({ baseName: 'Jeff', tag: 'AB12CD' });
      expect(parsePlayerIdentity('JeffAB12CD')).toEqual({ baseName: 'Jeff', tag: 'AB12CD' });
      expect(parsePlayerIdentity('Jeff')).toEqual({ baseName: 'Jeff', tag: '' });
      expect(getCleanName('Jeff#AB12CD')).toBe('Jeff');
      expect(getItemTag('Jeff#AB12CD')).toBe('AB12CD');
      expect(getIdentityKey('Jeff#ab12cd')).toBe('jeff#AB12CD');
    });

    it('matches only identical player identities (same name and tag)', () => {
      expect(isSamePlayerIdentity('Jeff#AB12CD', 'jeff#ab12cd')).toBe(true);
      expect(isSamePlayerIdentity('JeffAB12CD', 'Jeff#AB12CD')).toBe(true);
      expect(isSamePlayerIdentity('Jeff#AB12CD', 'Jeff#XY98ZZ')).toBe(false);
      expect(isSamePlayerIdentity('Jeff#AB12CD', 'Jeff')).toBe(false);
      expect(isSamePlayerIdentity('Jeff', 'Jeff#AB12CD')).toBe(false);
      expect(isSamePlayerIdentity('Alice#AB12CD', 'Jeff#AB12CD')).toBe(false);
      expect(isSamePlayerIdentity('Jeff', 'jeff')).toBe(true);
      expect(isSamePlayerIdentity('', 'Jeff#AB12CD')).toBe(false);
    });
  });

  describe('local tag persistence across delete and recreate', () => {
    it('preserves the exact tag when deleting a name and recreating the same name', async () => {
      const first = await resolvePlayerName('Jeff');
      expect(first).not.toBeNull();
      await saveActivePlayerName(first!.finalName);

      // Simulate "Not you?"
      await clearActivePlayerName();
      expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();

      // Recreating "Jeff" (even with different casing) restores the exact same tag
      const recreated = await resolvePlayerName('jeff');
      expect(recreated?.suffix).toBe(first!.suffix);
      expect(recreated?.finalName).toBe(`jeff#${first!.suffix}`);
      expect(isSamePlayerIdentity(first!.finalName, recreated!.finalName)).toBe(true);
    });

    it('remembers separate tags for multiple names used on the same device', async () => {
      const jeff = await resolvePlayerName('Jeff');
      await saveActivePlayerName(jeff!.finalName);

      await clearActivePlayerName();

      const sarah = await resolvePlayerName('Sarah');
      await saveActivePlayerName(sarah!.finalName);

      await clearActivePlayerName();

      const jeffAgain = await resolvePlayerName('Jeff');
      expect(jeffAgain!.finalName).toBe(jeff!.finalName);

      const sarahAgain = await resolvePlayerName('Sarah');
      expect(sarahAgain!.finalName).toBe(sarah!.finalName);
    });

    it('does not truncate uppercase 7+ letter inputs when resolving a new player name', async () => {
      const resolved = await resolvePlayerName('JEFFREY');
      expect(resolved?.baseName).toBe('JEFFREY');
      expect(resolved?.finalName).toMatch(/^JEFFREY#[A-Z0-9]{6}$/);
    });

    it('rejects profane names in validatePlayerName and resolvePlayerName', async () => {
      expect(validatePlayerName('sh1t')).toEqual({
        ok: false,
        reason: 'profanity',
        message: PROFANITY_ERROR_MESSAGE,
      });
      expect(await resolvePlayerName('fuck')).toBeNull();
      expect(await resolvePlayerName('b1tch')).toBeNull();
      expect(await resolvePlayerName('f#uck')).toBeNull();

      // Clean Scunthorpe names still resolve normally
      const cassie = await resolvePlayerName('Cassie');
      expect(cassie?.baseName).toBe('Cassie');
      expect(cassie?.finalName).toMatch(/^Cassie#[A-Z0-9]{6}$/);
    });
  });

  describe('per-identity solved dates and legacy migration', () => {
    it('tracks solved dates per exact identity rather than globally', async () => {
      await markIdentitySolvedDate('Jeff#AB12CD', '2026-11-28');

      expect(await hasIdentitySolvedDate('Jeff#AB12CD', '2026-11-28')).toBe(true);
      expect(await hasIdentitySolvedDate('Jeff#AB12CD', '2026-11-29')).toBe(false);
      // Different Jeff or different player is not marked solved
      expect(await hasIdentitySolvedDate('Jeff#XY98ZZ', '2026-11-28')).toBe(false);
      expect(await hasIdentitySolvedDate('Sarah#112233', '2026-11-28')).toBe(false);
    });

    it('migrates legacy last_frog_name and last_solved_date before clearing active name', async () => {
      // Pre-upgrade state: only last_frog_name and last_solved_date exist
      await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Jeff#OLD123');
      await AsyncStorage.setItem(LEGACY_LAST_SOLVED_DATE_KEY, '2026-11-28');

      await clearActivePlayerName();

      expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();
      expect(await AsyncStorage.getItem(LEGACY_LAST_SOLVED_DATE_KEY)).toBeNull();

      const tagsRaw = await AsyncStorage.getItem(FROG_NAME_TAGS_KEY);
      expect(JSON.parse(tagsRaw || '{}')).toEqual({ jeff: 'OLD123' });

      const recreated = await resolvePlayerName('Jeff');
      expect(recreated?.finalName).toBe('Jeff#OLD123');
      expect(await hasIdentitySolvedDate('Jeff#OLD123', '2026-11-28')).toBe(true);
    });

    it('migrates legacy storage automatically when reading active player name', async () => {
      await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
      await AsyncStorage.setItem(LEGACY_LAST_SOLVED_DATE_KEY, '2026-11-28');

      const active = await getActivePlayerName();
      expect(active).toBe('Alice#ABC123');
      expect(await hasIdentitySolvedDate('Alice#ABC123', '2026-11-28')).toBe(true);
      expect(await AsyncStorage.getItem(LEGACY_LAST_SOLVED_DATE_KEY)).toBeNull();
    });
  });
});
