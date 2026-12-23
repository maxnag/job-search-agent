import type { IPastedVacancyAnswer } from '@job-agent/shared';

import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';

/**
 * What the browser extension shows of a vacancy: the essence, the main requirements and the verdicts
 *
 * @param {VacancyCardType} card
 *
 * @returns {IPastedVacancyAnswer}
 */
export function toPastedVacancyAnswer(card: VacancyCardType): IPastedVacancyAnswer {
  const languages = card.extraction?.programmingLanguages ?? [];

  return {
    vacancy_id: card.vacancyId,
    title: card.title,
    company: card.company,
    summary: card.extraction?.summary ?? '',
    required_languages: languages.filter(language => language.required).map(language => language.name),
    preferred_languages: languages.filter(language => !language.required).map(language => language.name),
    frameworks: card.extraction?.frameworks ?? [],
    years_required: card.extraction?.yearsRequired ?? null,
    hebrew: card.extraction?.hebrew ?? null,
    matches: card.matches.map(({ profile, verdict, findings }) => ({ profile, verdict, findings }))
  };
}
