import type { IStoredVacancyData, IStoredVacancySkill } from '../../vacancies/interfaces/stored-vacancy-data.interface.js';
import type { IVacancyData, IVacancySkill } from '../../vacancies/interfaces/vacancy-data.interface.js';

/**
 * The normalized extraction under the names `vacancy_data` stores it with
 *
 * @param {IVacancyData} data
 *
 * @returns {IStoredVacancyData}
 */
export function toStoredVacancyData(data: IVacancyData): IStoredVacancyData {
  const { workMode, requiredLanguages, preferredLanguages, frameworks, yearsRequired, ...rest } = data;
  const store = (skill: IVacancySkill): IStoredVacancySkill => ({ key: skill.key, name: skill.name, is_unknown: skill.isUnknown });

  return {
    ...rest,
    work_mode: workMode,
    required_languages: requiredLanguages.map(store),
    preferred_languages: preferredLanguages.map(store),
    frameworks: frameworks.map(store),
    years_required: yearsRequired
  };
}

/**
 * `vacancy_data` as the extraction wrote it, or undefined for a row without one or with another shape
 *
 * @param {Record<string, unknown> | null} data
 *
 * @returns {IVacancyData | undefined}
 */
export function readVacancyData(data: Record<string, unknown> | null): IVacancyData | undefined {
  if (
    !data ||
    !Array.isArray(data.required_languages) ||
    !Array.isArray(data.preferred_languages) ||
    !Array.isArray(data.frameworks) ||
    typeof data.hebrew !== 'string'
  ) {
    return undefined;
  }

  const { work_mode, required_languages, preferred_languages, frameworks, years_required, ...rest } = data as unknown as IStoredVacancyData;
  const read = (skill: IStoredVacancySkill): IVacancySkill => ({ key: skill.key, name: skill.name, isUnknown: skill.is_unknown });

  return {
    ...rest,
    workMode: work_mode,
    requiredLanguages: required_languages.map(read),
    preferredLanguages: preferred_languages.map(read),
    frameworks: frameworks.map(read),
    yearsRequired: years_required
  };
}
