export const PROFANITY_ERROR_MESSAGE = 'That name is not allowed. Please choose another.';
export const INVALID_NAME_ERROR_MESSAGE = 'Please enter a valid name.';

export type UsernameValidationResult =
  | { ok: true; baseName: string }
  | { ok: false; reason: 'empty' | 'profanity'; message: string };

const INVISIBLE_CHARS_RE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0]/g;

const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;

const HOMOGLYPH_MAP: Record<string, string> = {
  // Cyrillic lookalikes
  а: 'a',
  А: 'A',
  в: 'b',
  В: 'B',
  с: 'c',
  С: 'C',
  ԁ: 'd',
  е: 'e',
  Е: 'E',
  ɡ: 'g',
  н: 'h',
  Н: 'H',
  і: 'i',
  І: 'I',
  ј: 'j',
  Ј: 'J',
  к: 'k',
  К: 'K',
  ӏ: 'l',
  м: 'm',
  М: 'M',
  ո: 'n',
  о: 'o',
  О: 'O',
  р: 'p',
  Р: 'P',
  ѕ: 's',
  Ѕ: 'S',
  т: 't',
  Т: 'T',
  у: 'y',
  У: 'Y',
  ѵ: 'v',
  ԝ: 'w',
  х: 'x',
  Х: 'X',
  ꮪ: 's',
  // Greek lookalikes
  α: 'a',
  Α: 'A',
  β: 'b',
  Β: 'B',
  ε: 'e',
  Ε: 'E',
  η: 'n',
  Η: 'H',
  ι: 'i',
  Ι: 'I',
  κ: 'k',
  Κ: 'K',
  μ: 'm',
  Μ: 'M',
  ν: 'v',
  Ν: 'N',
  ο: 'o',
  Ο: 'O',
  ρ: 'p',
  Ρ: 'P',
  σ: 's',
  ς: 's',
  τ: 't',
  Τ: 'T',
  υ: 'u',
  Υ: 'Y',
  χ: 'x',
  Χ: 'X',
  // Special Latin variants
  ß: 'ss',
  ø: 'o',
  Ø: 'O',
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ı: 'i',
  ſ: 's',
};

let homoglyphRe: RegExp | null = null;
function getHomoglyphRe(): RegExp {
  if (!homoglyphRe) {
    homoglyphRe = new RegExp(`[${Object.keys(HOMOGLYPH_MAP).join('')}]`, 'g');
  }
  return homoglyphRe;
}

const LEET_CHAR_MAP: Record<string, string> = {
  '0': 'o',
  '1': '1',
  '!': '1',
  '|': '1',
  '2': 'z',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  $: 's',
  '6': 'g',
  '9': 'g',
  '7': 't',
  '+': 't',
  '8': 'b',
  '(': 'c',
  '<': 'c',
};

const SYMBOL_LEET_MAP: Record<string, string> = {
  '!': '1',
  '|': '1',
  '@': 'a',
  $: 's',
  '+': 't',
  '(': 'c',
  '<': 'c',
};

// Unambiguous profanity, slurs, and explicit vulgar terms matched even inside compounds.
const SUBSTRING_PROFANITY: readonly string[] = [
  // F-word variants
  'fuck',
  'fvck',
  'phuck',
  'phuk',
  'fuq',
  'fuker',
  'fuking',
  'fuked',
  'fuku',
  'fukyou',
  'fukoff',
  'fukface',
  'fukboy',
  'fukboi',
  'fukwit',
  'fuktard',
  'fukshit',
  'mothafuk',
  'motherfuk',
  'muthafuk',
  'dafuq',
  'dafuk',
  'wtfuk',
  // S-word variants
  'shit',
  'shyt',
  'shite',
  'bullshit',
  'dipshit',
  'horseshit',
  'batshit',
  'apeshit',
  'dogshit',
  'holyshit',
  // B-word & general profanity
  'bitch',
  'biatch',
  'beatch',
  'bastard',
  'bellend',
  'bollock',
  'buttfuck',
  'buttplug',
  'buttsex',
  // C-word & sexual terms
  'cunt',
  'kunt',
  'cock',
  'clitoris',
  'cumshot',
  'cumming',
  'cumslut',
  'cumdump',
  'cumstain',
  'cumrag',
  'cumsock',
  'creampie',
  'cunniling',
  'cuckold',
  // D-word
  'dick',
  'dildo',
  'douche',
  'dumbass',
  'deepthroat',
  // Explicit ass/anal compounds (bare "ass" and "anal" are token-only to avoid Scunthorpe false positives)
  'asshole',
  'arsehole',
  'asswipe',
  'asshat',
  'assface',
  'assclown',
  'asslick',
  'assmunch',
  'assfuck',
  'assrape',
  'assplay',
  'jackass',
  'badass',
  'fatass',
  'smartass',
  'hardass',
  'lardass',
  'kissass',
  'kickass',
  'wiseass',
  'bitchass',
  'punkass',
  'deadass',
  'weakass',
  'brokeass',
  'bigass',
  'eatass',
  'myass',
  'urass',
  'yourass',
  'datass',
  'phatass',
  'bareass',
  'halfass',
  'soreass',
  'tightass',
  'analsex',
  'analfuck',
  'analplug',
  'analbead',
  'analingus',
  // P-word
  'pussy',
  'penis',
  'porn',
  'pornhub',
  'pissed',
  'pisser',
  'pissoff',
  'pisshead',
  'pedophil',
  'paedophil',
  'prostitut',
  'pubic',
  'precum',
  'prickface',
  // Other vulgar / explicit sexual terms
  'whore',
  'slut',
  'skank',
  'scumbag',
  'scrotum',
  'schlong',
  'smegma',
  'testicle',
  'titty',
  'titties',
  'twats',
  'twatface',
  'boobies',
  'boobie',
  'bigboobs',
  'niceboobs',
  'bigtits',
  'nicetits',
  'showtits',
  'titjob',
  'titfuck',
  'blowjob',
  'handjob',
  'rimjob',
  'footjob',
  'gangbang',
  'gangrape',
  'mindrape',
  'rapist',
  'molest',
  'incest',
  'bestial',
  'zoophil',
  'necrophil',
  'vagina',
  'vulva',
  'labia',
  'foreskin',
  'ballsack',
  'nutsack',
  'jackoff',
  'jerkoff',
  'masturbat',
  'ejaculat',
  'orgasm',
  'erection',
  'queef',
  'jizz',
  'spunk',
  'wanker',
  'wanking',
  'wankstain',
  'hentai',
  'onlyfans',
  'chaturbate',
  'xvideos',
  'redtube',
  'xhamster',
  'milf',
  'dilf',
  'gilf',
  'bukkake',
  'fellatio',
  'goddamn',
  'dammit',
  'knobhead',
  'suckmy',
  'suckdick',
  'suckcock',
  'suckballs',
  'eatshit',
  'killyourself',
  'killurself',
  // Slurs & hate speech
  'nigger',
  'nigga',
  'niggaz',
  'niggah',
  'nigguh',
  'niggur',
  'niggor',
  'niggr',
  'niglet',
  'faggot',
  'fagot',
  'faggit',
  'fagget',
  'faggy',
  'fagboy',
  'faglord',
  'fagass',
  'chink',
  'wetback',
  'beaner',
  'zipperhead',
  'towelhead',
  'raghead',
  'cameljockey',
  'porchmonkey',
  'jigaboo',
  'jiggaboo',
  'darkie',
  'darky',
  'pickaninny',
  'redskin',
  'honky',
  'honkey',
  'tranny',
  'trannie',
  'shemale',
  'ladyboy',
  'retard',
  'spastic',
  'mongoloid',
  'nazi',
  'hitler',
  'swastika',
  'gestapo',
  'siegheil',
  'whitepower',
  'whitepride',
  'libtard',
  'fucktard',
  'shitard',
];

// Vowelless profanity abbreviations: matched on standard/leetspeak passes,
// but excluded from the digit-stripped pass so names like "HotSh0t" or "B4tch" stay allowed.
const VOWELLESS_SUBSTRING_PROFANITY: readonly string[] = [
  'fck',
  'btch',
  'nggr',
  'ngga',
  'bullsht',
  'dipsht',
];

// Short or ambiguous terms matched only as full tokens (space/punctuation/camelCase/digit-trimmed)
// or as the entire squeezed username.
const TOKEN_PROFANITY: readonly string[] = [
  'ass',
  'asses',
  'ahole',
  'anal',
  'arse',
  'arses',
  'bdsm',
  'boner',
  'boob',
  'boobs',
  'chode',
  'clit',
  'clits',
  'coon',
  'coons',
  'crap',
  'cum',
  'cums',
  'dago',
  'dagos',
  'damn',
  'damned',
  'damnit',
  'dyke',
  'dykes',
  'fack',
  'fag',
  'fags',
  'fap',
  'faps',
  'fapping',
  'feck',
  'fuk',
  'fuks',
  'fux',
  'fuxk',
  'gook',
  'gooks',
  'gtfo',
  'heil',
  'hoe',
  'hoes',
  'hore',
  'jap',
  'japs',
  'kike',
  'kikes',
  'kkk',
  'kraut',
  'krauts',
  'kys',
  'lmfao',
  'minge',
  'negro',
  'negros',
  'negroes',
  'nsfw',
  'nude',
  'nudes',
  'paki',
  'pakis',
  'pedo',
  'pedos',
  'piss',
  'prick',
  'pricks',
  'pube',
  'pubes',
  'rape',
  'raped',
  'raper',
  'rapes',
  'raping',
  'sambo',
  'semen',
  'sex',
  'sexy',
  'shat',
  'smut',
  'spaz',
  'spazz',
  'sperm',
  'spic',
  'spics',
  'spick',
  'stfu',
  'thot',
  'thots',
  'tit',
  'tits',
  'turd',
  'turds',
  'twat',
  'wank',
  'wanks',
  'wop',
  'wops',
  'wtf',
];

const VOWELLESS_TOKEN_PROFANITY: readonly string[] = ['sht'];

// Explicit asterisk/hash-censored profanity patterns checked before stripping symbols.
const CENSORED_PATTERNS: readonly RegExp[] = [
  /f[*#]{1,2}ck/i,
  /f[*#]{2}k/i,
  /sh[*#]+t/i,
  /b[*#]+tch/i,
  /c[*#]+nt/i,
  /d[*#]+ck/i,
  /c[*#]+ck/i,
  /p[*#]+ssy/i,
  /a[*#]{2}h[o0]le/i,
  /n[*#]+gg[ae3]/i,
  /f[*#]+gg[o0]t/i,
  /wh[*#]+re/i,
  /sl[*#]+t/i,
];

// Innocent names/words whose spans exempt overlapping substring profanity matches (Scunthorpe protection).
const SAFE_ALLOWLIST: readonly string[] = [
  // "cock" false positives
  'peacock',
  'hancock',
  'hitchcock',
  'cockatoo',
  'woodcock',
  'babcock',
  'alcock',
  'cockpit',
  'cocktail',
  'cockney',
  'cockroach',
  'shuttlecock',
  'weathercock',
  'gamecock',
  'stopcock',
  'petcock',
  'haycock',
  'maycock',
  'laycock',
  'wilcock',
  'willcock',
  'adcock',
  'pocock',
  'simcock',
  'glasscock',
  'heacock',
  // "dick" false positives
  'dickens',
  'dickson',
  'dickinson',
  'dickerson',
  'dickenson',
  'dickey',
  'dickie',
  'riddick',
  'benedick',
  'mobydick',
  'freddick',
  'maddick',
  // "shit" false positives (common South Asian & Japanese names)
  'ishita',
  'akshita',
  'harshita',
  'rishita',
  'rakshita',
  'lakshita',
  'darshita',
  'arshita',
  'nishita',
  'roshita',
  'aashita',
  'vrishita',
  'yamashita',
  'kinoshita',
  'morishita',
  'takeshita',
  'matsushita',
  'yoshito',
  'yoshitaka',
  'toshitaka',
  'mishit',
  // "cunt"/"kunt" false positives
  'scunthorpe',
  'shakuntala',
  'shakunthala',
  'kunta',
  // Other false positives
  'therapist',
  'therapists',
  'ashkenazi',
  'vandyke',
  'cummings',
  'fukuoka',
  'fukuda',
  'fukui',
  'fukushima',
];

/**
 * Compiles a canonical lowercase word into a run-length-aware regex source string.
 * - Single letters allow elongation (`f` -> `f+`), double letters require >=2 (`ss` -> `s{2,}`).
 * - `i` and `l` also accept the sentinel `1` (mapped from `1`, `!`, `|`) so ambiguous leetspeak
 *   like `d11d0`, `c11t`, `s1ut`, and `sh1t` all match in a single pass.
 */
function compileRunPattern(word: string): string {
  let pattern = '';
  let idx = 0;

  while (idx < word.length) {
    const ch = word[idx];
    let count = 1;
    while (idx + count < word.length && word[idx + count] === ch) {
      count++;
    }

    const atom = ch === 'i' ? '[i1]' : ch === 'l' ? '[l1]' : ch;
    pattern += count === 1 ? `${atom}+` : `${atom}{${count},}`;
    idx += count;
  }

  return pattern;
}

interface TrieNode {
  children: Map<string, TrieNode>;
  words?: Array<{ word: string; vowelless: boolean }>;
}

interface CompiledIndex {
  exactProfanityBySkeleton: Map<string, Array<{ word: string; vowelless: boolean }>>;
  exactSafeBySkeleton: Map<string, string[]>;
  substringTrie: TrieNode;
  safeTrie: TrieNode;
}

/**
 * Collapses a normalized string into a canonical run-length skeleton where `i`, `l`, and `1`
 * share one equivalence class (`I`) and consecutive identical characters collapse to one.
 * Any string matching `compileRunPattern(word)` is mathematically guaranteed to have
 * `toSkeleton(word)` as an exact match (for full-string checks) or contiguous substring
 * (for substring checks), allowing zero-regex pre-filtering on clean usernames.
 */
function toSkeleton(str: string): string {
  let out = '';
  let prev = '';
  for (let i = 0; i < str.length; i++) {
    const raw = str[i];
    const ch = raw === '1' || raw === 'i' || raw === 'l' ? 'I' : raw;
    if (ch !== prev) {
      out += ch;
      prev = ch;
    }
  }
  return out;
}

function createTrieNode(): TrieNode {
  return { children: new Map() };
}

function insertIntoTrie(root: TrieNode, key: string, word: string, vowelless: boolean): void {
  let node = root;
  for (let i = 0; i < key.length; i++) {
    const ch = key[i];
    let next = node.children.get(ch);
    if (!next) {
      next = createTrieNode();
      node.children.set(ch, next);
    }
    node = next;
  }
  if (!node.words) {
    node.words = [];
  }
  node.words.push({ word, vowelless });
}

let compiledIndex: CompiledIndex | null = null;

function getCompiledIndex(): CompiledIndex {
  if (compiledIndex) return compiledIndex;

  const exactProfanityBySkeleton = new Map<string, Array<{ word: string; vowelless: boolean }>>();
  const exactSafeBySkeleton = new Map<string, string[]>();
  const substringTrie = createTrieNode();
  const safeTrie = createTrieNode();

  const addExactProfanity = (word: string, vowelless: boolean) => {
    const sk = toSkeleton(word);
    let bucket = exactProfanityBySkeleton.get(sk);
    if (!bucket) {
      bucket = [];
      exactProfanityBySkeleton.set(sk, bucket);
    }
    bucket.push({ word, vowelless });
  };

  for (const w of TOKEN_PROFANITY) {
    addExactProfanity(w, false);
  }
  for (const w of VOWELLESS_TOKEN_PROFANITY) {
    addExactProfanity(w, true);
  }
  for (const w of SUBSTRING_PROFANITY) {
    addExactProfanity(w, false);
    insertIntoTrie(substringTrie, toSkeleton(w), w, false);
  }
  for (const w of VOWELLESS_SUBSTRING_PROFANITY) {
    addExactProfanity(w, true);
    insertIntoTrie(substringTrie, toSkeleton(w), w, true);
  }
  for (const w of SAFE_ALLOWLIST) {
    const sk = toSkeleton(w);
    let bucket = exactSafeBySkeleton.get(sk);
    if (!bucket) {
      bucket = [];
      exactSafeBySkeleton.set(sk, bucket);
    }
    bucket.push(w);
    insertIntoTrie(safeTrie, sk, w, false);
  }

  compiledIndex = {
    exactProfanityBySkeleton,
    exactSafeBySkeleton,
    substringTrie,
    safeTrie,
  };
  return compiledIndex;
}

const exactWordRegexCache = new Map<string, RegExp>();
const globalWordRegexCache = new Map<string, RegExp>();

function getExactWordRegex(word: string): RegExp {
  let re = exactWordRegexCache.get(word);
  if (!re) {
    re = new RegExp(`^(?:${compileRunPattern(word)})$`);
    exactWordRegexCache.set(word, re);
  }
  return re;
}

function getGlobalWordRegex(word: string): RegExp {
  let re = globalWordRegexCache.get(word);
  if (!re) {
    re = new RegExp(compileRunPattern(word), 'g');
    globalWordRegexCache.set(word, re);
  }
  return re;
}

function isExactSafeAllowlisted(normalized: string, skeleton?: string): boolean {
  if (!normalized || normalized.length < 3) return false;
  const { exactSafeBySkeleton } = getCompiledIndex();
  const candidates = exactSafeBySkeleton.get(skeleton ?? toSkeleton(normalized));
  if (!candidates) return false;
  for (const word of candidates) {
    if (getExactWordRegex(word).test(normalized)) {
      return true;
    }
  }
  return false;
}

function collectTrieCandidates(
  root: TrieNode,
  skeleton: string,
  includeVowelless: boolean
): string[] {
  const found: string[] = [];
  let seen: Set<string> | null = null;
  for (let i = 0; i < skeleton.length; i++) {
    let node: TrieNode | undefined = root.children.get(skeleton[i]);
    let j = i + 1;
    while (node) {
      if (node.words) {
        for (const entry of node.words) {
          if (!includeVowelless && entry.vowelless) continue;
          if (!seen) {
            seen = new Set<string>();
          }
          if (!seen.has(entry.word)) {
            seen.add(entry.word);
            found.push(entry.word);
          }
        }
      }
      if (j >= skeleton.length) break;
      node = node.children.get(skeleton[j++]);
    }
  }
  return found;
}

function hasNonAscii(raw: string): boolean {
  for (let i = 0; i < raw.length; i++) {
    if (raw.charCodeAt(i) >= 0x80) return true;
  }
  return false;
}

function cleanUnicode(raw: string): string {
  if (!hasNonAscii(raw)) return raw;
  return raw
    .replace(INVISIBLE_CHARS_RE, '')
    .replace(getHomoglyphRe(), (ch) => HOMOGLYPH_MAP[ch] ?? ch)
    .normalize('NFKD')
    .replace(COMBINING_MARKS_RE, '');
}

function collapseLongRuns(text: string): string {
  // Preserves triple letters like "kkk" while preventing excessive run lengths
  return text.replace(/(.)\1{3,}/g, '$1$1$1');
}

function normalizeFullLeet(raw: string): string {
  const lower = raw.toLowerCase();
  let mapped = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ch >= 'a' && ch <= 'z') {
      mapped += ch;
    } else if (LEET_CHAR_MAP[ch]) {
      mapped += LEET_CHAR_MAP[ch];
    }
  }
  return collapseLongRuns(mapped.replace(/vv/g, 'w').replace(/ph/g, 'f'));
}

function normalizeSymbolsKeepLetters(raw: string): string {
  const lower = raw.toLowerCase();
  let mapped = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ch >= 'a' && ch <= 'z') {
      mapped += ch;
    } else if (SYMBOL_LEET_MAP[ch]) {
      mapped += SYMBOL_LEET_MAP[ch];
    }
  }
  return collapseLongRuns(mapped.replace(/vv/g, 'w').replace(/ph/g, 'f'));
}

function stripSymbolsKeepAlnum(raw: string): string {
  const alnum = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return collapseLongRuns(alnum.replace(/vv/g, 'w').replace(/ph/g, 'f'));
}

function normalizeLettersOnly(raw: string): string {
  const letters = raw.toLowerCase().replace(/[^a-z]/g, '');
  return collapseLongRuns(letters.replace(/vv/g, 'w').replace(/ph/g, 'f'));
}

function findSafeSpans(normalized: string, skeleton?: string): [number, number][] {
  if (!normalized || normalized.length < 3) return [];
  const { safeTrie } = getCompiledIndex();
  const candidates = collectTrieCandidates(safeTrie, skeleton ?? toSkeleton(normalized), true);
  if (candidates.length === 0) return [];

  const spans: [number, number][] = [];
  for (const word of candidates) {
    const re = getGlobalWordRegex(word);
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(normalized)) !== null) {
      spans.push([match.index, match.index + match[0].length]);
      if (match[0].length === 0) re.lastIndex++;
    }
  }
  return spans;
}

function hasUncoveredSubstringMatch(
  normalized: string,
  includeVowelless: boolean
): boolean {
  if (!normalized || normalized.length < 3) return false;

  const sk = toSkeleton(normalized);
  const { substringTrie } = getCompiledIndex();
  const candidates = collectTrieCandidates(substringTrie, sk, includeVowelless);
  if (candidates.length === 0) {
    return false;
  }

  let safeSpans: [number, number][] | null = null;
  for (const word of candidates) {
    const re = getGlobalWordRegex(word);
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(normalized)) !== null) {
      if (safeSpans === null) {
        safeSpans = findSafeSpans(normalized, sk);
      }
      const start = match.index;
      const end = start + match[0].length;
      const covered = safeSpans.some(([s, e]) => s <= start && end <= e);
      if (!covered) {
        return true;
      }
      if (match[0].length === 0) re.lastIndex++;
    }
  }

  return false;
}

function matchesExactProfanity(normalized: string, includeVowelless: boolean): boolean {
  if (!normalized || normalized.length < 3) return false;

  const sk = toSkeleton(normalized);
  if (isExactSafeAllowlisted(normalized, sk)) return false;

  const { exactProfanityBySkeleton } = getCompiledIndex();
  const candidates = exactProfanityBySkeleton.get(sk);
  if (!candidates) return false;

  for (const entry of candidates) {
    if (!includeVowelless && entry.vowelless) continue;
    if (getExactWordRegex(entry.word).test(normalized)) {
      return true;
    }
  }
  return false;
}

function splitCamelCase(token: string): string[] {
  return token
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(' ')
    .filter(Boolean);
}

function isPureDigits(str: string): boolean {
  return /^\d+$/.test(str);
}

function stripOuterDigits(str: string): string {
  return str.replace(/^\d+/, '').replace(/\d+$/, '');
}

/**
 * Extracts the display base name from a username that may include a trailing 6-char `#TAG`.
 * Only strips `#TAG` when it matches a valid 6-character alphanumeric suffix so obfuscated
 * strings like `f#uck` are inspected in full.
 */
export function extractUsernameBase(rawUsername: string): string {
  if (!rawUsername) return '';
  const trimmed = rawUsername.trim();
  if (!trimmed) return '';
  const tagMatch = trimmed.match(/^(.*?)#([A-Za-z0-9]{6})$/);
  if (tagMatch) {
    return tagMatch[1].trim();
  }
  return trimmed;
}

/**
 * Returns true if the given username (or display name) contains profanity, slurs,
 * or common leetspeak/separator/Unicode bypass attempts.
 */
export function containsProfanity(rawInput: string): boolean {
  if (!rawInput || typeof rawInput !== 'string') return false;

  const cleaned = cleanUnicode(rawInput).trim();
  if (!cleaned) return false;

  // 1. Catch asterisk/hash-censored swears like "f*ck", "f**k", "sh*t", "c*nt"
  if (cleaned.includes('*') || cleaned.includes('#')) {
    for (const pattern of CENSORED_PATTERNS) {
      if (pattern.test(cleaned)) {
        return true;
      }
    }
  }

  // 2. Token-level checks (spaces, punctuation, and camelCase boundaries)
  const rawTokens = cleaned.split(/[^a-zA-Z0-9@$!|+<(]+/).filter(Boolean);

  for (const rawToken of rawTokens) {
    if (isPureDigits(rawToken)) continue;

    const tokenFullLeet = normalizeFullLeet(rawToken);
    if (matchesExactProfanity(tokenFullLeet, true)) {
      return true;
    }

    const tokenWithoutOuterDigits = stripOuterDigits(rawToken);
    const tokenCoreFullLeet = normalizeFullLeet(tokenWithoutOuterDigits);
    if (tokenCoreFullLeet) {
      if (matchesExactProfanity(tokenCoreFullLeet, true)) {
        return true;
      }
      if (hasUncoveredSubstringMatch(tokenCoreFullLeet, true)) {
        return true;
      }
    }

    // If the full token (with or without outer digits) is wholly allowlisted (e.g., "VanDyke", "Peacock", "P3acock"),
    // skip camelCase sub-splitting and digit-stripping on this token.
    const isWhollyAllowlisted =
      (tokenFullLeet && isExactSafeAllowlisted(tokenFullLeet)) ||
      (tokenCoreFullLeet && isExactSafeAllowlisted(tokenCoreFullLeet));

    if (!isWhollyAllowlisted) {
      // Check camelCase sub-tokens (e.g., "BigAss", "HotSex", "BigSh17", "PeacockF1u2c3k")
      const subTokens = splitCamelCase(rawToken);
      if (subTokens.length > 1) {
        for (const sub of subTokens) {
          if (isPureDigits(sub)) continue;
          const subFull = normalizeFullLeet(sub);
          if (matchesExactProfanity(subFull, true)) {
            return true;
          }
          const subCore = normalizeFullLeet(stripOuterDigits(sub));
          if (
            subCore &&
            (matchesExactProfanity(subCore, true) || hasUncoveredSubstringMatch(subCore, true))
          ) {
            return true;
          }
          const subWhollyAllowlisted =
            (subFull && isExactSafeAllowlisted(subFull)) ||
            (subCore && isExactSafeAllowlisted(subCore));
          if (!subWhollyAllowlisted) {
            const subLetters = normalizeLettersOnly(sub);
            if (
              subLetters &&
              (matchesExactProfanity(subLetters, false) ||
                hasUncoveredSubstringMatch(subLetters, false))
            ) {
              return true;
            }
          }
        }
      }

      // Symbol-only leetspeak pass (keeps letters + @/$//!|+(<, ignores digits).
      // Skip when the full-leet form already contains an allowlisted safe span (e.g., "BigP3acock" -> "bigpeacock")
      // so dropping a leetspeak digit doesn't break the allowlist match.
      const tokenHasAllowlistedSpan =
        findSafeSpans(tokenFullLeet).length > 0 ||
        (tokenCoreFullLeet ? findSafeSpans(tokenCoreFullLeet).length > 0 : false);

      if (!tokenHasAllowlistedSpan) {
        const tokenSymbolNorm = normalizeSymbolsKeepLetters(rawToken);
        if (
          tokenSymbolNorm &&
          (matchesExactProfanity(tokenSymbolNorm, false) ||
            hasUncoveredSubstringMatch(tokenSymbolNorm, false))
        ) {
          return true;
        }
      }

      // Symbol-stripped keeping digits (catches "f@cking" -> "fcking" while keeping "HotSh0t" / "P3acock" safe)
      if (/[@$!|+<(]/.test(rawToken)) {
        const tokenAlnum = stripSymbolsKeepAlnum(rawToken);
        if (
          tokenAlnum &&
          (matchesExactProfanity(tokenAlnum, true) || hasUncoveredSubstringMatch(tokenAlnum, true))
        ) {
          return true;
        }
      }
    }
  }

  // 3. Squeezed whole-string checks (catches spaced/punctuated evasion like "f.u.c.k", "f u c k", "a s s", "a.5.5")
  const squeezedRaw = cleaned.replace(/[^a-zA-Z0-9@$!|+<(]/g, '');
  if (!squeezedRaw || isPureDigits(squeezedRaw)) {
    return false;
  }

  const squeezedFullLeet = normalizeFullLeet(squeezedRaw);
  if (matchesExactProfanity(squeezedFullLeet, true)) {
    return true;
  }

  const squeezedCore = stripOuterDigits(squeezedRaw);
  const squeezedCoreFullLeet = normalizeFullLeet(squeezedCore);
  if (squeezedCoreFullLeet) {
    if (matchesExactProfanity(squeezedCoreFullLeet, true)) {
      return true;
    }
    if (hasUncoveredSubstringMatch(squeezedCoreFullLeet, true)) {
      return true;
    }
  }

  // Symbol-stripped keeping digits across the squeezed string (catches "f @ c k i n g" -> "fcking")
  if (/[@$!|+<(]/.test(squeezedRaw)) {
    const squeezedAlnum = stripSymbolsKeepAlnum(squeezedRaw);
    if (
      squeezedAlnum &&
      (matchesExactProfanity(squeezedAlnum, true) || hasUncoveredSubstringMatch(squeezedAlnum, true))
    ) {
      return true;
    }
  }

  // Letters-only squeezed pass (catches digit-interleaving like "f1u2c3k", "s9h8i7t",
  // while skipping vowelless abbreviations and inputs containing allowlisted full-leet spans like "BigP3acock").
  const hasAllowlistedFullLeetSpan =
    findSafeSpans(squeezedFullLeet).length > 0 ||
    (squeezedCoreFullLeet ? findSafeSpans(squeezedCoreFullLeet).length > 0 : false);

  if (!hasAllowlistedFullLeetSpan) {
    const squeezedLettersOnly = normalizeLettersOnly(squeezedRaw);
    if (
      squeezedLettersOnly &&
      (matchesExactProfanity(squeezedLettersOnly, false) ||
        hasUncoveredSubstringMatch(squeezedLettersOnly, false))
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates a player's display name before accepting/saving/submitting it.
 */
export function validateUsername(rawInput: string): UsernameValidationResult {
  if (typeof rawInput !== 'string') {
    return { ok: false, reason: 'empty', message: INVALID_NAME_ERROR_MESSAGE };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty', message: INVALID_NAME_ERROR_MESSAGE };
  }

  const rawBase = extractUsernameBase(trimmed);
  if (!rawBase) {
    return { ok: false, reason: 'empty', message: INVALID_NAME_ERROR_MESSAGE };
  }

  // Check profanity before slicing to 12 chars so longer profane words can't sneak past via truncation
  if (containsProfanity(rawBase)) {
    return { ok: false, reason: 'profanity', message: PROFANITY_ERROR_MESSAGE };
  }

  const baseName = rawBase.length > 12 ? rawBase.slice(0, 12).trim() : rawBase;
  if (!baseName) {
    return { ok: false, reason: 'empty', message: INVALID_NAME_ERROR_MESSAGE };
  }

  // Require at least one alphanumeric character so names aren't stripped to empty by the leaderboard API
  if (!/[a-zA-Z0-9]/.test(cleanUnicode(baseName))) {
    return { ok: false, reason: 'empty', message: INVALID_NAME_ERROR_MESSAGE };
  }

  if (baseName !== rawBase && containsProfanity(baseName)) {
    return { ok: false, reason: 'profanity', message: PROFANITY_ERROR_MESSAGE };
  }

  return { ok: true, baseName };
}
