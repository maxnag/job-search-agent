import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WEB_URL, chromeMock } from '../test/chrome.mock.js';
import { VACANCY } from '../test/pasted-vacancy.fixture.js';
import { vacancyElements } from './vacancy.view.js';

/**
 * The elements of a vacancy inside one parent
 *
 * @param {Parameters<typeof vacancyElements>[0]} vacancy
 *
 * @returns {HTMLElement}
 */
function render(vacancy: Parameters<typeof vacancyElements>[0]): HTMLElement {
  const root = document.createElement('main');

  root.append(...vacancyElements(vacancy));

  return root;
}

describe('vacancyElements', () => {
  beforeEach(() => {
    vi.stubGlobal('chrome', chromeMock());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the verdict with its reasons, the essence and only the requirements the vacancy names', () => {
    const root = render(VACANCY);

    expect(root.querySelector('h1')?.textContent).toBe('Data Engineer');
    expect(root.querySelector('h2')?.textContent).toBe('Almost fits — main');
    expect(root.querySelector('li')?.textContent).toBe('asks for 4 years');
    expect(root.textContent).toContain('Data pipelines.');
    expect([...root.querySelectorAll('dt')].map(label => label.textContent)).toEqual([
      'Years of experience',
      'Languages, required',
      'Frameworks and tools',
      'Hebrew'
    ]);
    expect([...root.querySelectorAll('dd')].map(value => value.textContent)).toEqual(['4', 'Python, SQL', 'Airflow', 'An advantage']);
    expect(root.querySelector('a')?.href).toBe(`${WEB_URL}/vacancies/8`);
  });

  it('says when there is no resume to match with', () => {
    const root = render({ ...VACANCY, matches: [], years_required: null, hebrew: null });

    expect(root.textContent).toContain('There is no resume to match with');
    expect(root.querySelectorAll('dt')).toHaveLength(2);
  });

  it('shows markup of the page as text, never as elements', () => {
    const markup = '<img src=x onerror="alert(1)">';
    const root = render({ ...VACANCY, title: markup, company: markup, summary: markup, frameworks: [markup] });

    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('h1')?.textContent).toBe(markup);
  });
});
