import { UIChangeTopicEnum } from '@job-agent/shared';

/**
 * The topics each section of the web shows, by the first segment of its address after the language
 *
 * @type {Readonly<Record<string, readonly UIChangeTopicEnum[]>>}
 */
const SECTION_TOPICS: Readonly<Record<string, readonly UIChangeTopicEnum[]>> = {
  '': [
    UIChangeTopicEnum.VACANCIES,
    UIChangeTopicEnum.APPLICATIONS,
    UIChangeTopicEnum.SOURCES,
    UIChangeTopicEnum.VIEWED,
    UIChangeTopicEnum.JOB_MAIL
  ],
  vacancies: [UIChangeTopicEnum.VACANCIES, UIChangeTopicEnum.APPLICATIONS, UIChangeTopicEnum.VIEWED],
  applications: [UIChangeTopicEnum.APPLICATIONS, UIChangeTopicEnum.VIEWED, UIChangeTopicEnum.JOB_MAIL],
  companies: [UIChangeTopicEnum.VACANCIES, UIChangeTopicEnum.SOURCES, UIChangeTopicEnum.VIEWED],
  sources: [UIChangeTopicEnum.SOURCES, UIChangeTopicEnum.CANDIDATES],
  resumes: [UIChangeTopicEnum.RESUMES]
};

/**
 * The page at this address shows data of this topic — a change of it should refresh the page
 *
 * @param {string} pathname  The address without the language: `/vacancies/12`
 * @param {UIChangeTopicEnum} topic
 *
 * @returns {boolean}
 */
export function pageShowsTopic(pathname: string, topic: UIChangeTopicEnum): boolean {
  const section = pathname.split('/')[1] ?? '';

  return SECTION_TOPICS[section]?.includes(topic) ?? false;
}

/**
 * Sections whose address with a second segment is the page of one record
 *
 * @type {readonly string[]}
 */
const RECORD_SECTIONS: readonly string[] = ['vacancies', 'applications', 'companies'];

/**
 * Pages of a section that are lists though their address has a second segment
 *
 * @type {readonly string[]}
 */
const SECTION_LISTS: readonly string[] = ['mail-replies'];

/**
 * The page at this address is the page of one record — a vacancy, an application, a company
 *
 * @param {string} pathname  The address without the language: `/vacancies/12`
 *
 * @returns {boolean}
 */
export function isRecordPage(pathname: string): boolean {
  const [, section = '', record = ''] = pathname.split('/');

  return RECORD_SECTIONS.includes(section) && record !== '' && !SECTION_LISTS.includes(record);
}
