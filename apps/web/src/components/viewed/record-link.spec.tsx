import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ViewedKindEnum } from '@job-agent/shared';

import { markViewedAction } from '@/app/[locale]/actions';

import { renderWithProviders } from '../../../test/render';
import { ExternalRecordLink } from './external-record-link';
import { MarkViewed } from './mark-viewed';
import { RecordLink } from './record-link';
import { viewedLinkStyle } from './viewed-link-style.helper';

vi.mock('@/app/[locale]/actions', () => ({ markViewedAction: vi.fn(async () => Promise.resolve()) }));

const EXTERNAL = { href: 'https://careers.example.com', kind: ViewedKindEnum.SOURCE, recordKey: '3' };

afterEach(() => {
  vi.mocked(markViewedAction).mockReset().mockResolvedValue(undefined);
});

describe('viewedLinkStyle', () => {
  it('tells an opened record from a new one', () => {
    expect(viewedLinkStyle(true)).toEqual({ c: 'dimmed', fw: 400 });
    expect(viewedLinkStyle(false)).toEqual({ fw: 600 });
  });
});

describe('RecordLink', () => {
  it('leads to the page of the record and marks nothing itself', () => {
    renderWithProviders(
      <RecordLink href="/vacancies/7" isViewed={false}>
        Backend Developer
      </RecordLink>
    );

    expect(screen.getByRole('link', { name: 'Backend Developer' }).getAttribute('href')).toBe('/en/vacancies/7');
    expect(markViewedAction).not.toHaveBeenCalled();
  });
});

describe('ExternalRecordLink', () => {
  it('opens in a new tab and marks a new record on a press', async () => {
    renderWithProviders(
      <ExternalRecordLink {...EXTERNAL} isViewed={false}>
        Acme
      </ExternalRecordLink>
    );

    const link = screen.getByRole('link', { name: 'Acme' });

    await userEvent.click(link);

    expect(link.getAttribute('target')).toBe('_blank');
    expect(markViewedAction).toHaveBeenCalledWith(ViewedKindEnum.SOURCE, '3');
  });

  it('marks on the middle button, not on the right one', () => {
    renderWithProviders(
      <ExternalRecordLink {...EXTERNAL} isViewed={false}>
        Acme
      </ExternalRecordLink>
    );

    const link = screen.getByRole('link', { name: 'Acme' });

    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 2 }));
    expect(markViewedAction).not.toHaveBeenCalled();
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    expect(markViewedAction).toHaveBeenCalledOnce();
  });

  it('sends nothing for a record already opened', async () => {
    renderWithProviders(
      <ExternalRecordLink {...EXTERNAL} isViewed>
        Acme
      </ExternalRecordLink>
    );

    await userEvent.click(screen.getByRole('link', { name: 'Acme' }));

    expect(markViewedAction).not.toHaveBeenCalled();
  });

  it('survives a mark that failed', async () => {
    vi.mocked(markViewedAction).mockRejectedValue(new Error('offline'));
    renderWithProviders(
      <ExternalRecordLink {...EXTERNAL} isViewed={false}>
        Acme
      </ExternalRecordLink>
    );

    await userEvent.click(screen.getByRole('link', { name: 'Acme' }));

    expect(markViewedAction).toHaveBeenCalledOnce();
  });
});

describe('MarkViewed', () => {
  it('marks a new record once it is shown', () => {
    renderWithProviders(<MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="7" isViewed={false} />);

    expect(markViewedAction).toHaveBeenCalledWith(ViewedKindEnum.VACANCY, '7');
  });

  it('sends nothing for a record already opened', () => {
    renderWithProviders(<MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="7" isViewed />);

    expect(markViewedAction).not.toHaveBeenCalled();
  });

  it('sends the mark once in the strict mode of React, which runs the effect twice', () => {
    render(
      <StrictMode>
        <MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="7" isViewed={false} />
      </StrictMode>
    );

    expect(markViewedAction).toHaveBeenCalledOnce();
  });

  it('marks the next record when the same component shows another one', () => {
    const { rerender } = renderWithProviders(<MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="7" isViewed={false} />);

    rerender(<MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="8" isViewed={false} />);

    expect(markViewedAction).toHaveBeenNthCalledWith(2, ViewedKindEnum.VACANCY, '8');
  });

  it('survives a mark that failed', async () => {
    vi.mocked(markViewedAction).mockRejectedValue(new Error('offline'));
    renderWithProviders(<MarkViewed kind={ViewedKindEnum.VACANCY} recordKey="7" isViewed={false} />);

    await vi.waitFor(() => expect(markViewedAction).toHaveBeenCalledOnce());
  });
});
