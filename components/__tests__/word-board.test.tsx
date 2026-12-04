import React from 'react';
import { Animated } from 'react-native';
import { render } from '@testing-library/react-native';

import { WordBoard } from '../game/word-board';

describe('WordBoard shake behavior', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not shake on initial mount even if shakeTrigger is non-zero, and shakes only when incremented', async () => {
    const sequenceSpy = jest.spyOn(Animated, 'sequence');

    const { rerender } = await render(
      <WordBoard
        targetWord="PLANET"
        revealedPrefix="P"
        hintedLettersCount={0}
        userInput=""
        isGameOver={false}
        shakeTrigger={2}
        resetTrigger={1}
      />
    );

    expect(sequenceSpy).not.toHaveBeenCalled();

    // Incrementing shakeTrigger triggers a shake
    await rerender(
      <WordBoard
        targetWord="PLANET"
        revealedPrefix="P"
        hintedLettersCount={0}
        userInput="PZ"
        isGameOver={false}
        shakeTrigger={3}
        resetTrigger={1}
      />
    );

    expect(sequenceSpy).toHaveBeenCalledTimes(1);

    // Resetting shakeTrigger back to 0 on a new round does NOT shake
    sequenceSpy.mockClear();
    await rerender(
      <WordBoard
        targetWord="GARDEN"
        revealedPrefix="G"
        hintedLettersCount={0}
        userInput=""
        isGameOver={false}
        shakeTrigger={0}
        resetTrigger={2}
      />
    );

    expect(sequenceSpy).not.toHaveBeenCalled();
  });
});
