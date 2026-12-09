import { UIChangeTopicEnum } from '@job-agent/shared';

/**
 * The topics each section of the web shows, by the first segment of its address after the language
 *
 * @type {Readonly<Record<string, readonly UIChangeTopicEnum[]>>}
 */
const SECTION_TOPICS: Readonly<Record<string, readonly UIChangeTopicEnum[]>> = {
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
