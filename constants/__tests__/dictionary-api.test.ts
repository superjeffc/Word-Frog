import {
  DICTIONARY_API_BASE_URL,
  MAX_WORD_REQUEST_NOTE_LENGTH,
  isRequestableWord,
  submitWordRequest,
} from '../dictionary-api';

describe('isRequestableWord', () => {
  it('accepts valid 2-20 letter words', () => {
    expect(isRequestableWord('rizz')).toBe(true);
    expect(isRequestableWord('  QI  ')).toBe(true);
    expect(isRequestableWord('BRRR')).toBe(true);
    expect(isRequestableWord('A'.repeat(2))).toBe(true);
    expect(isRequestableWord('AB'.repeat(10))).toBe(true);
  });

  it('rejects empty, single-letter, overly long, non-alpha, or 4+ repeated-letter words', () => {
    expect(isRequestableWord('')).toBe(false);
    expect(isRequestableWord('A')).toBe(false);
    expect(isRequestableWord('A123')).toBe(false);
    expect(isRequestableWord('hello-world')).toBe(false);
    expect(isRequestableWord('A'.repeat(4))).toBe(false);
    expect(isRequestableWord('BOOOO')).toBe(false);
    expect(isRequestableWord('AB'.repeat(11))).toBe(false);
  });
});

describe('submitWordRequest', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('validates word client-side without calling fetch', async () => {
    const mockFetch = jest.fn();
    global.fetch = mockFetch as any;

    const result = await submitWordRequest({ word: 'aaaa', mode: 'daily' });
    expect(result.status).toBe('error');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('validates note length client-side without calling fetch', async () => {
    const mockFetch = jest.fn();
    global.fetch = mockFetch as any;

    const result = await submitWordRequest({
      word: 'rizz',
      note: 'x'.repeat(MAX_WORD_REQUEST_NOTE_LENGTH + 1),
      mode: 'daily',
    });
    expect(result.status).toBe('error');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('returns submitted on 201 response', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        status: 'submitted',
        word: 'RIZZ',
        issueNumber: 42,
        message: '"RIZZ" has been submitted for dictionary review!',
      }),
    });
    global.fetch = mockFetch as any;

    const result = await submitWordRequest({
      word: ' rizz ',
      note: '  Charisma  ',
      mode: 'daily',
    });

    expect(result).toEqual({
      status: 'submitted',
      word: 'RIZZ',
      issueNumber: 42,
      message: '"RIZZ" has been submitted for dictionary review!',
    });

    expect(mockFetch).toHaveBeenCalledWith(`${DICTIONARY_API_BASE_URL}/request-word`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: 'RIZZ', note: 'Charisma', mode: 'daily' }),
    });
  });

  it('returns already_requested on 409 conflict', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        status: 'already_requested',
        word: 'RIZZ',
        issueNumber: 42,
        message: '"RIZZ" has already been requested and is pending review.',
      }),
    }) as any;

    const result = await submitWordRequest({ word: 'rizz', mode: 'practice' });
    expect(result.status).toBe('already_requested');
  });

  it('returns already_in_dictionary on 409 dictionary conflict', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        status: 'already_in_dictionary',
        word: 'APPLE',
        error: '"APPLE" is already in the dictionary!',
      }),
    }) as any;

    const result = await submitWordRequest({ word: 'apple', mode: 'daily' });
    expect(result.status).toBe('already_in_dictionary');
  });

  it('returns rate_limited on 429 response', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 429,
      json: async () => ({
        status: 'rate_limited',
        error: 'Too many requests',
      }),
    }) as any;

    const result = await submitWordRequest({ word: 'rizz', mode: 'daily' });
    expect(result).toEqual({
      status: 'rate_limited',
      message: 'Too many requests',
    });
  });

  it('returns error on network failure', async () => {
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('offline')) as any;

    const result = await submitWordRequest({ word: 'rizz', mode: 'daily' });
    expect(result.status).toBe('error');
    expect(console.error).toHaveBeenCalled();
  });
});
