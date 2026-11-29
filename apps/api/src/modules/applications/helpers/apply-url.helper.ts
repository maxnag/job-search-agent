/**
 * Where to apply for a vacancy: its copy on the board of the company when its own page is never opened (LinkedIn,
 * Glassdoor), else its own page
 *
 * @param {string} url
 * @param {string | null} textURL
 *
 * @returns {string}
 */
export function applyURL(url: string, textURL: string | null): string {
  return textURL ?? url;
}
