import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import { StatusMessage } from '../status-message';

const mockCreateElement = React.createElement;
const mockText = Text;

jest.mock('@expo/vector-icons/Ionicons', () => {
  return function MockIonicons(props: { name: string }) {
    return mockCreateElement(mockText, { testID: `icon-${props.name}` }, props.name);
  };
});

describe('StatusMessage', () => {
  it('renders neutral prompt without an icon', async () => {
    const { getByText, queryByTestId } = await render(
      <StatusMessage text='5 letters. Starts with "F"' tone="neutral" />
    );

    expect(getByText('5 letters. Starts with "F"')).toBeTruthy();
    expect(queryByTestId(/icon-/)).toBeNull();
  });

  it('renders error message with close-circle icon', async () => {
    const { getByText, getByTestId } = await render(
      <StatusMessage text='"SMMM" is not in our dictionary.' tone="error" />
    );

    expect(getByText('"SMMM" is not in our dictionary.')).toBeTruthy();
    expect(getByTestId('icon-close-circle-outline')).toBeTruthy();
  });

  it('renders win message with trophy icon and subtext', async () => {
    const { getByText, getByTestId } = await render(
      <StatusMessage text={'BULLSEYE!\n\nCome back tomorrow for another word!'} tone="win" />
    );

    expect(getByText('BULLSEYE!')).toBeTruthy();
    expect(getByText('Come back tomorrow for another word!')).toBeTruthy();
    expect(getByTestId('icon-trophy-outline')).toBeTruthy();
  });
});
