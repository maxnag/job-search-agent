import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SourceCandidateDecisionEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { decideCandidateAction } from '@/app/[locale]/sources/actions';

import { renderWithProviders } from '../../../test/render';
import { CandidateActions } from './candidate-actions';

vi.mock('@/app/[locale]/sources/actions', () => ({ decideCandidateAction: vi.fn() }));

describe('CandidateActions', () => {
  afterEach(() => {
    vi.mocked(decideCandidateAction).mockReset();
  });

  it.each([
    [SourceCandidateStatusEnum.PROPOSED, ['Add', 'Ignore']],
    [SourceCandidateStatusEnum.EMPTY, ['Add', 'Ignore']],
    [SourceCandidateStatusEnum.UNREAD, ['Add', 'Ignore']],
    [SourceCandidateStatusEnum.IGNORED, ['Add']],
    [SourceCandidateStatusEnum.ADDED, []]
  ])('offers the decisions a %s candidate can take', (status, buttons) => {
    renderWithProviders(<CandidateActions sourceCandidateId={7} status={status} />);

    expect(screen.queryAllByRole('button').map(button => button.textContent)).toEqual(buttons);
  });

  it('sends the decision of the pressed button', async () => {
    vi.mocked(decideCandidateAction).mockResolvedValue(true);
    renderWithProviders(<CandidateActions sourceCandidateId={7} status={SourceCandidateStatusEnum.PROPOSED} />);

    await userEvent.click(screen.getByRole('button', { name: 'Ignore' }));

    await waitFor(() => expect(decideCandidateAction).toHaveBeenCalledWith(7, SourceCandidateDecisionEnum.IGNORE));
    expect(screen.queryByText(/Not saved/)).toBeNull();
  });

  it('says a decision was not saved', async () => {
    vi.mocked(decideCandidateAction).mockResolvedValue(false);
    renderWithProviders(<CandidateActions sourceCandidateId={7} status={SourceCandidateStatusEnum.PROPOSED} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Not saved. The API may be stopped.')).toBeDefined();
  });
});
