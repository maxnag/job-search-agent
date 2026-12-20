import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../../test/render';
import { StatTile } from './stat-tile';

describe('StatTile', () => {
  it('shows the label, the count and a rise against the period before', () => {
    renderWithProviders(<StatTile label="CVs sent" value={47} previous={40} />);

    expect(screen.getByText('CVs sent')).toBeDefined();
    expect(screen.getByText('47')).toBeDefined();
    expect(screen.getByText('+7')).toBeDefined();
  });

  it('shows a price instead of the plain number, with a remark under it', () => {
    renderWithProviders(<StatTile label="Today" value={0.0078} text="$0.0078" note="12 calls" />);

    expect(screen.getByText('$0.0078')).toBeDefined();
    expect(screen.getByText('12 calls')).toBeDefined();
  });

  it('shows a fall with its sign', () => {
    renderWithProviders(<StatTile label="CVs sent" value={47} previous={84} />);

    expect(screen.getByText('-37')).toBeDefined();
  });

  it('shows no change when the count did not move or has no period', () => {
    const { container } = renderWithProviders(
      <>
        <StatTile label="Offers" value={0} previous={0} />
        <StatTile label="Silent" value={3} />
      </>
    );

    expect(container.querySelectorAll('svg')).toHaveLength(0);
  });

  it('paints a rise green and a rise of refusals red', () => {
    const { container } = renderWithProviders(
      <>
        <StatTile label="Answered" value={5} previous={2} />
        <StatTile label="Rejected" value={5} previous={2} riseIsBad />
      </>
    );
    const changes = [...container.querySelectorAll('svg')].map(icon => icon.parentElement?.getAttribute('style') ?? '');

    expect(changes[0]).toContain('teal');
    expect(changes[1]).toContain('red');
  });
});
