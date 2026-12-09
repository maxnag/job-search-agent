import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './navigation';

const received = vi.hoisted(() => ({ props: undefined as Record<string, unknown> | undefined }));

vi.mock('next-intl/navigation', () => ({
  createNavigation: () => ({
    Link: (props: Record<string, unknown> & { children: React.ReactNode }) => {
      received.props = props;

      return <a href={String(props.href)}>{props.children}</a>;
    },
    redirect: vi.fn(),
    usePathname: vi.fn(),
    useRouter: vi.fn(),
    getPathname: vi.fn()
  })
}));
vi.mock('@/components/link-pending-hint', () => ({ LinkPendingHint: () => <span data-testid="hint" /> }));

describe('Link', () => {
  it('never prefetches its page, whatever the caller passes', () => {
    render(<Link {...({ href: '/vacancies', prefetch: true } as React.ComponentProps<typeof Link>)}>Vacancies</Link>);

    expect(received.props?.prefetch).toBe(false);
    expect(received.props?.href).toBe('/vacancies');
  });

  it('carries the hint of a navigation after its text', () => {
    render(<Link href="/companies">Companies</Link>);

    const link = screen.getByRole('link', { name: 'Companies' });

    expect(link.lastElementChild?.getAttribute('data-testid')).toBe('hint');
  });
});
