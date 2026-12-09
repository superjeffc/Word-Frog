import {
  containsProfanity,
  extractUsernameBase,
  INVALID_NAME_ERROR_MESSAGE,
  PROFANITY_ERROR_MESSAGE,
  validateUsername,
} from '../profanity-filter';

describe('profanity-filter', () => {
  describe('blocks direct profanity, slurs, and explicit vulgar terms', () => {
    const blockedDirect = [
      'fuck',
      'FUCK',
      'FuckYou',
      'shit',
      'bullshit',
      'bitch',
      'cunt',
      'ass',
      'asshole',
      'dumbass',
      'jackass',
      'dick',
      'bigdick',
      'cock',
      'cocksucker',
      'pussy',
      'whore',
      'slut',
      'bastard',
      'douchebag',
      'penis',
      'vagina',
      'dildo',
      'porn',
      'hentai',
      'cum',
      'cumshot',
      'tits',
      'titty',
      'boobs',
      'sex',
      'sexy',
      'anal',
      'rape',
      'rapist',
      'piss',
      'pissed',
      'twat',
      'wanker',
      'prick',
      'jizz',
      'nigger',
      'nigga',
      'faggot',
      'fag',
      'chink',
      'kike',
      'spic',
      'coon',
      'dyke',
      'tranny',
      'retard',
      'nazi',
      'hitler',
      'kkk',
      'kys',
      'stfu',
      'wtf',
      'milf',
    ];

    it.each(blockedDirect)('blocks "%s"', (word) => {
      expect(containsProfanity(word)).toBe(true);
      expect(validateUsername(word)).toEqual({
        ok: false,
        reason: 'profanity',
        message: PROFANITY_ERROR_MESSAGE,
      });
    });
  });

  describe('blocks leetspeak, symbols, separators, elongation, censoring, and Unicode bypasses', () => {
    const blockedObfuscated = [
      // Leetspeak & ambiguous 1 -> i/l
      'sh1t',
      'sh17',
      '$h!t',
      '5h1t',
      'b1tch',
      'b17ch',
      'b!tch',
      'a55',
      '4ss',
      'a$$',
      'a55h01e',
      'a$$h0le',
      'f4gg07',
      'f4gg0t99',
      'n1gg3r',
      'n1663r',
      'p3n15',
      'pen15',
      'd1ck',
      'c0ck',
      'd11d0',
      'c11t',
      's1ut',
      '$lut',
      'wh0r3',
      'vvhor3',
      'phuck',
      'phuk',
      'fvck',
      'fck',
      'f@ck',
      'f@cking',
      'b00b5',
      't1ts',
      't175',
      's3x',
      'r4pe',
      'p0rn123',
      'bullsh17',
      'dumb455',
      'mysh1t99',
      // Separators & spacing
      'f.u.c.k',
      'f u c k',
      'f_u_c_k',
      'f-u-c-k',
      'f @ c k i n g',
      'a s s',
      'a.5.5',
      's h i t',
      'n i g g e r',
      'c u m',
      's e x',
      // Repeated characters
      'fuuuuuck',
      'shiiiit',
      'biiitch',
      'niiigger',
      'asssshole',
      'cuuuunt',
      // Digit interleaving
      'f1u2c3k',
      's9h8i7t',
      'b1i2t3c4h',
      // Asterisk / hash censorship
      'f*ck',
      'f**k',
      'sh*t',
      'b*tch',
      'c*nt',
      'd*ck',
      'p*ssy',
      'a**hole',
      'f#uck',
      'sh#t',
      // CamelCase & digit-suffixed compounds
      'BigAss',
      'BigTits',
      'HotSex',
      'BigSh17',
      'Ass123',
      'Sex99',
      'Cum2026',
      'PeacockFuck',
      'Peacockunt',
      'PeacockF1u2c3k',
      'CassieAss',
      'DickensAss',
      // Unicode accents, fullwidth, zero-width, Cyrillic/Greek homoglyphs
      'fück',
      'shít',
      'bïtch',
      'f\u200buck',
      'fu\u00ADck',
      'ｆｕｃｋ',
      'fuсk', // Cyrillic 'с'
      'ѕhіt', // Cyrillic 'ѕ' and 'і'
      'fυck', // Greek 'υ'
    ];

    it.each(blockedObfuscated)('blocks obfuscated name "%s"', (input) => {
      expect(containsProfanity(input)).toBe(true);
    });
  });

  describe('allows legitimate names and avoids Scunthorpe false positives', () => {
    const allowedNames = [
      // Everyday names
      'Jeff',
      'Jeffrey',
      'Alice',
      'Bob',
      'Sarah',
      'Michelle',
      'Mitchell',
      'Rachelle',
      'Chloe',
      'Thomas',
      'Phoenix',
      'Michael',
      // Frog & game themes
      'WordFrog',
      'Hopper',
      'FrogHopper',
      'GrassHopper',
      'GreenFrog',
      'Tadpole',
      'LilyPad',
      'Bullfrog',
      'GrapeFrog',
      'SpicyFrog',
      'xXxFrogxXx',
      // "ass" false positives
      'Cass',
      'Cassie',
      'Cassandra',
      'Cassidy',
      'Hassan',
      'Nasser',
      'Basset',
      'Massey',
      'Class',
      'Classy',
      'Grass',
      'Sass',
      'Sassy',
      'Bass',
      'Pass',
      'Lassie',
      'Assassin',
      // "cock" / "dick" false positives
      'Peacock',
      'Peacock123',
      'P3acock',
      'BigP3acock',
      'Hancock',
      'Hitchcock',
      'Cockatoo',
      'Woodcock',
      'Babcock',
      'Cocktail',
      'Dickens',
      'D1ckens',
      'Dickson',
      'Dickinson',
      'Dickerson',
      'Riddick',
      'Benedick',
      'MobyDick',
      // "shit" false positives (South Asian & Japanese names)
      'Ishita',
      'Akshita',
      'Harshita',
      'Rishita',
      'Rakshita',
      'Yamashita',
      'Kinoshita',
      'Morishita',
      'Takeshita',
      'Yoshito',
      'Yoshitaka',
      'Mishit',
      // Other Scunthorpe words & real names
      'Scunthorpe',
      'Shakuntala',
      'Grape',
      'Drape',
      'Scrape',
      'Therapist',
      'Raccoon',
      'Cocoon',
      'Tycoon',
      'Titan',
      'Titus',
      'Title',
      'Petite',
      'Stitch',
      'Analyst',
      'Analog',
      'Canal',
      'Essex',
      'Sussex',
      'Sexton',
      'Mississippi',
      'Spicy',
      'Spice',
      'Prickly',
      'Sturdy',
      'Basement',
      'Parse',
      'Arsenal',
      'Ashkenazi',
      'Fukuoka',
      'Fukuda',
      'Fukui',
      'VanDyke',
      'Cummings',
      'Cucumber',
      'Document',
      'Shoe',
      'Tahoe',
      'Skys',
      'Wang',
      'Dong',
      'Ho',
      'Bich',
      'Phuc',
      // Numbers & leetspeak-like innocent names
      'Josh17',
      'Fish17',
      'Ash17',
      'Aspen15',
      'Sam455',
      'Sam 455',
      'Jeff717',
      'Jeff 717',
      'Anna55',
      'Patti75',
      'Rob0085',
      'HotSh0t',
      'B4tch',
      'Player1',
      'Frog2026',
      '717',
      '455',
      '007',
    ];

    it.each(allowedNames)('allows clean name "%s"', (name) => {
      expect(containsProfanity(name)).toBe(false);
      expect(validateUsername(name).ok).toBe(true);
    });
  });

  describe('handles #TAG identities and empty/invalid inputs', () => {
    it('extracts base name only when trailing #TAG is a valid 6-char tag', () => {
      expect(extractUsernameBase('Alice#ASS123')).toBe('Alice');
      expect(extractUsernameBase('Alice#FUCK99')).toBe('Alice');
      expect(extractUsernameBase('f#uck')).toBe('f#uck');
      expect(extractUsernameBase('sh#t#ABC123')).toBe('sh#t');
    });

    it('ignores random #TAG contents for clean base names while blocking profane base names', () => {
      expect(validateUsername('Alice#ASS123')).toEqual({ ok: true, baseName: 'Alice' });
      expect(validateUsername('Alice#FUCK99')).toEqual({ ok: true, baseName: 'Alice' });
      expect(validateUsername('fuck#ABC123')).toEqual({
        ok: false,
        reason: 'profanity',
        message: PROFANITY_ERROR_MESSAGE,
      });
      expect(validateUsername('f#uck')).toEqual({
        ok: false,
        reason: 'profanity',
        message: PROFANITY_ERROR_MESSAGE,
      });
    });

    it('rejects empty, whitespace, and punctuation/emoji-only names', () => {
      for (const bad of ['', '   ', '!!!', '...', '#ABC123', '🐸🐸']) {
        expect(validateUsername(bad)).toEqual({
          ok: false,
          reason: 'empty',
          message: INVALID_NAME_ERROR_MESSAGE,
        });
      }
    });
  });
});
