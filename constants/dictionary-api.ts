export const DICTIONARY_API_BASE_URL = 'https://word-frog-dictionary-api.superjeffc.workers.dev';

export const MIN_REQUEST_WORD_LENGTH = 2;
export const MAX_REQUEST_WORD_LENGTH = 20;
export const MAX_WORD_REQUEST_NOTE_LENGTH = 280;

export type WordRequestMode = 'daily' | 'practice';

export type WordRequestResult =
  | { status: 'submitted'; word: string; message: string; issueNumber?: number }
  | { status: 'already_requested'; word: string; message: string; issueNumber?: number }
  | { status: 'already_in_dictionary'; word: string; message: string }
  | { status: 'rate_limited'; message: string }
  | { status: 'error'; message: string };

export function isRequestableWord(rawWord: string): boolean {
  if (!rawWord || typeof rawWord !== 'string') {
    return false;
  }
  const normalized = rawWord.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(normalized)) {
    return false;
  }
  if (normalized.length < MIN_REQUEST_WORD_LENGTH || normalized.length > MAX_REQUEST_WORD_LENGTH) {
    return false;
  }
  if (/(.)\1{3,}/.test(normalized)) {
    return false;
  }
  return true;
}

export async function submitWordRequest(params: {
  word: string;
  note?: string;
  mode: WordRequestMode;
}): Promise<WordRequestResult> {
  const normalizedWord = params.word.trim().toUpperCase();
  const trimmedNote = (params.note ?? '').trim();

  if (!isRequestableWord(normalizedWord)) {
    return {
      status: 'error',
      message: 'Please enter a valid word (2-20 letters A-Z).',
    };
  }

  if (trimmedNote.length > MAX_WORD_REQUEST_NOTE_LENGTH) {
    return {
      status: 'error',
      message: `Note must be ${MAX_WORD_REQUEST_NOTE_LENGTH} characters or fewer.`,
    };
  }

  try {
    const response = await fetch(`${DICTIONARY_API_BASE_URL}/request-word`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        word: normalizedWord,
        note: trimmedNote || undefined,
        mode: params.mode,
      }),
    });

    const data = await response.json().catch(() => ({})) as {
      status?: string;
      word?: string;
      issueNumber?: number;
      message?: string;
      error?: string;
    };

    if (response.ok) {
      return {
        status: 'submitted',
        word: data.word || normalizedWord,
        issueNumber: data.issueNumber,
        message: data.message || `"${normalizedWord}" has been submitted for dictionary review!`,
      };
    }

    if (response.status === 409 && data.status === 'already_requested') {
      return {
        status: 'already_requested',
        word: data.word || normalizedWord,
        issueNumber: data.issueNumber,
        message: data.message || `"${normalizedWord}" has already been requested and is pending review.`,
      };
    }

    if (response.status === 409 && data.status === 'already_in_dictionary') {
      return {
        status: 'already_in_dictionary',
        word: data.word || normalizedWord,
        message: data.error || `"${normalizedWord}" is already in the dictionary!`,
      };
    }

    if (response.status === 429) {
      return {
        status: 'rate_limited',
        message: data.error || 'Too many word requests right now. Please try again later.',
      };
    }

    return {
      status: 'error',
      message: data.error || 'Could not submit word request right now. Please try again later.',
    };
  } catch (error) {
    console.error('Failed to submit word request:', error);
    return {
      status: 'error',
      message: 'Connection error. Could not submit word request.',
    };
  }
}
