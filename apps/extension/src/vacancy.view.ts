import type { IPastedVacancyAnswer } from '@job-agent/shared';

import { vacancyCardURL } from './web.client.js';

/**
 * An element with a text — always as text, never as HTML: it comes from the web (ADR-020)
 *
 * @param {TTag} tag
 * @param {string} text
 * @param {string} [className]
 *
 * @template TTag
 *
 * @returns {HTMLElementTagNameMap[TTag]}
 */
function textElement<TTag extends keyof HTMLElementTagNameMap>(tag: TTag, text: string, className = ''): HTMLElementTagNameMap[TTag] {
  const element = document.createElement(tag);

  element.textContent = text;
  element.className = className;

  return element;
}

/**
 * The verdict of every profile with its reasons
 *
 * @param {IPastedVacancyAnswer} vacancy
 *
 * @returns {HTMLElement[]}
 */
function verdictElements({ matches }: IPastedVacancyAnswer): HTMLElement[] {
  if (matches.length === 0) {
    return [textElement('p', chrome.i18n.getMessage('noMatches'))];
  }

  return matches.flatMap(match => {
    const reasons = document.createElement('ul');

    reasons.append(...match.findings.map(finding => textElement('li', finding.message, `verdict-${finding.effect}`)));

    const style = `verdict-${match.verdict}`;
    const verdict = chrome.i18n.getMessage(`verdict_${match.verdict}`);

    return [textElement('h2', `${verdict} — ${match.profile}`, style), reasons];
  });
}

/**
 * The main requirements, the ones the vacancy does not name left out
 *
 * @param {IPastedVacancyAnswer} vacancy
 *
 * @returns {HTMLElement[]}
 */
function requirementElements(vacancy: IPastedVacancyAnswer): HTMLElement[] {
  const rows: readonly (readonly [string, string])[] = [
    ['years', vacancy.years_required?.toString() ?? ''],
    ['requiredLanguages', vacancy.required_languages.join(', ')],
    ['preferredLanguages', vacancy.preferred_languages.join(', ')],
    ['frameworks', vacancy.frameworks.join(', ')],
    ['hebrew', vacancy.hebrew ? chrome.i18n.getMessage(`hebrew_${vacancy.hebrew}`) : '']
  ];
  const list = document.createElement('dl');

  for (const [label, value] of rows.filter(row => row[1] !== '')) {
    list.append(textElement('dt', chrome.i18n.getMessage(label)), textElement('dd', value));
  }

  return [textElement('h2', chrome.i18n.getMessage('requirements')), list];
}

/**
 * What the panel shows of an analysed vacancy: the verdicts, the essence, the main requirements, the link to its card
 *
 * @param {IPastedVacancyAnswer} vacancy
 *
 * @returns {HTMLElement[]}
 */
export function vacancyElements(vacancy: IPastedVacancyAnswer): HTMLElement[] {
  const link = textElement('a', chrome.i18n.getMessage('openCard'), 'card-link');

  link.href = vacancyCardURL(vacancy.vacancy_id);
  link.target = '_blank';

  return [
    textElement('h1', vacancy.title),
    textElement('p', vacancy.company, 'muted'),
    ...verdictElements(vacancy),
    textElement('h2', chrome.i18n.getMessage('summary')),
    textElement('p', vacancy.summary),
    ...requirementElements(vacancy),
    link
  ];
}
