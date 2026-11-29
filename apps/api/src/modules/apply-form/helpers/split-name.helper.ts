/**
 * First and last name of a full name — the first word, and the rest; a single word is a first name only
 *
 * @param {string | null} name
 *
 * @returns {{ firstName: string | null; lastName: string | null }}
 */
export function splitName(name: string | null): { firstName: string | null; lastName: string | null } {
  const words = (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(word => word !== '');
  const [firstName, ...rest] = words;

  return { firstName: firstName ?? null, lastName: rest.length > 0 ? rest.join(' ') : null };
}
