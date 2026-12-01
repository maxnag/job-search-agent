/**
 * A source the open vacancies come from
 */
export interface IVacancyFilterSourceValue {
  /**
   * Source id
   *
   * @var {number}
   */
  readonly sourceId: number;

  /**
   * Source name
   *
   * @var {string}
   */
  readonly name: string;
}

/**
 * A city of the open vacancies with its country
 */
export interface IVacancyFilterCityValue {
  /**
   * Country code, none when the vacancy has no country
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * City
   *
   * @var {string}
   */
  readonly city: string;
}

/**
 * The sources, countries and cities the open vacancies have
 */
export interface IVacancyFilterValues {
  /**
   * Sources
   *
   * @var {readonly IVacancyFilterSourceValue[]}
   */
  readonly sources: readonly IVacancyFilterSourceValue[];

  /**
   * Country codes
   *
   * @var {readonly string[]}
   */
  readonly countries: readonly string[];

  /**
   * Cities
   *
   * @var {readonly IVacancyFilterCityValue[]}
   */
  readonly cities: readonly IVacancyFilterCityValue[];
}
