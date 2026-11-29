import type { IResumeContacts } from '@job-agent/shared';

import type { IFormFillFile, IFormFillInput } from '../interfaces/form-filler.interface.js';
import { phoneCountry } from './phone-country.helper.js';
import { splitName } from './split-name.helper.js';

/**
 * What a form is filled in with, from the contacts of a resume version and its file
 *
 * @param {IResumeContacts} contacts
 * @param {IFormFillFile} resume
 *
 * @returns {IFormFillInput}
 */
export function formFillInput(contacts: IResumeContacts, resume: IFormFillFile): IFormFillInput {
  return {
    ...splitName(contacts.name),
    fullName: contacts.name,
    email: contacts.email,
    phone: contacts.phone,
    country: phoneCountry(contacts.phone),
    city: contacts.city,
    linkedin: contacts.linkedin,
    github: contacts.github,
    resume
  };
}
