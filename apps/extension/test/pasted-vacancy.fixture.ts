import { HebrewRequirementEnum, type IPastedVacancyAnswer, VacancyMatchVerdictEnum } from '@job-agent/shared';

/**
 * An analysed vacancy, as the web answers it
 *
 * @type {IPastedVacancyAnswer}
 */
export const VACANCY: IPastedVacancyAnswer = {
  vacancy_id: 8,
  title: 'Data Engineer',
  company: 'Northwind',
  summary: 'Data pipelines.',
  required_languages: ['Python', 'SQL'],
  preferred_languages: [],
  frameworks: ['Airflow'],
  years_required: 4,
  hebrew: HebrewRequirementEnum.ADVANTAGE,
  matches: [
    {
      profile: 'main',
      verdict: VacancyMatchVerdictEnum.ALMOST,
      findings: [{ rule: 'experience', effect: VacancyMatchVerdictEnum.ALMOST, message: 'asks for 4 years' }]
    }
  ]
};
