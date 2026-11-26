import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { WordRequestModal } from '../word-request-modal';
import * as dictionaryApi from '@/constants/dictionary-api';

describe('WordRequestModal', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the target word and submits with optional note', async () => {
    const submitSpy = jest.spyOn(dictionaryApi, 'submitWordRequest').mockResolvedValueOnce({
      status: 'submitted',
      word: 'RIZZ',
      issueNumber: 12,
      message: '"RIZZ" has been submitted for dictionary review!',
    });
    const onClose = jest.fn();
    const onCompleted = jest.fn();

    const { getByTestId, getByText } = await render(
      <WordRequestModal
        visible={true}
        word="RIZZ"
        mode="daily"
        onClose={onClose}
        onCompleted={onCompleted}
      />
    );

    expect(getByTestId('word-request-target').props.children).toBe('RIZZ');

    await fireEvent.changeText(getByTestId('word-request-note-input'), 'Common slang for charisma');
    expect(getByText('25/280')).toBeTruthy();

    await fireEvent.press(getByTestId('word-request-submit-btn'));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith({
        word: 'RIZZ',
        note: 'Common slang for charisma',
        mode: 'daily',
      });
      expect(onCompleted).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'submitted', word: 'RIZZ' })
      );
    });
  });

  it('displays an inline error when submission is rate limited', async () => {
    jest.spyOn(dictionaryApi, 'submitWordRequest').mockResolvedValueOnce({
      status: 'rate_limited',
      message: 'Too many word requests right now. Please try again later.',
    });
    const onClose = jest.fn();
    const onCompleted = jest.fn();

    const { getByTestId, findByTestId } = await render(
      <WordRequestModal
        visible={true}
        word="YEET"
        mode="practice"
        onClose={onClose}
        onCompleted={onCompleted}
      />
    );

    await fireEvent.press(getByTestId('word-request-submit-btn'));

    const errorBox = await findByTestId('word-request-error');
    expect(errorBox).toBeTruthy();
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('calls onClose when cancel button is pressed', async () => {
    const onClose = jest.fn();
    const onCompleted = jest.fn();

    const { getByTestId } = await render(
      <WordRequestModal
        visible={true}
        word="BESTIE"
        mode="daily"
        onClose={onClose}
        onCompleted={onCompleted}
      />
    );

    await fireEvent.press(getByTestId('word-request-cancel-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
