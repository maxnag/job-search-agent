import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RequestIdProvider } from '@/components/request-id-context';

import { renderWithProviders } from '../../../test/render';
import ErrorPage from './error';

describe('ErrorPage', () => {
  it('explains the failure and tries the page again on request', async () => {
    const reset = vi.fn();

    renderWithProviders(<ErrorPage error={new Error('The API is not reachable')} reset={reset} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Something went wrong' })).toBeDefined();
    expect(screen.queryByText('The API is not reachable')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(reset).toHaveBeenCalledOnce();
  });

  it('shows the request id of the page, so the failure can be found in the logs', () => {
    renderWithProviders(
      <RequestIdProvider requestId="0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d">
        <ErrorPage error={new Error('The API is not reachable')} reset={vi.fn()} />
      </RequestIdProvider>
    );

    expect(screen.getByText('Request id:')).toBeDefined();
    expect(screen.getByText('0b8a7c6d-1e2f-4a3b-9c8d-7e6f5a4b3c2d')).toBeDefined();
  });

  it('shows no request id where the page has none', () => {
    renderWithProviders(<ErrorPage error={new Error('The API is not reachable')} reset={vi.fn()} />);

    expect(screen.queryByText('Request id:')).toBeNull();
  });
});
