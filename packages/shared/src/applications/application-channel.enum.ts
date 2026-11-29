/**
 * How the owner sent an application: a form on the site — of the company or of its ATS board, which the owner cannot
 * tell apart —, LinkedIn, a platform with an account (Workday, AllJobs, Djinni and the like), an e-mail
 */
export enum ApplicationChannelEnum {
  FORM = 'form',
  LINKEDIN = 'linkedin',
  PLATFORM = 'platform',
  EMAIL = 'email'
}

/**
 * The value of the channel filter that selects the applications whose channel is not told
 *
 * @type {string}
 */
export const APPLICATION_NO_CHANNEL = 'none';
