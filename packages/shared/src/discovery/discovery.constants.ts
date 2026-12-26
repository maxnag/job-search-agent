/**
 * Redis hash of where the discovery stopped in its list of searches
 *
 * @type {string}
 */
export const DISCOVERY_REDIS_KEY = 'jsa:discovery';

/**
 * Field of the hash: index of the search the next run starts from
 *
 * @type {string}
 */
export const DISCOVERY_NEXT_STEP_FIELD = 'next_step';
