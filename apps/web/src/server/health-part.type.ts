/**
 * Our own services the API cannot work without
 *
 * @type {readonly ['postgres', 'redis']}
 */
export const HEALTH_PARTS = ['postgres', 'redis'] as const;

/**
 * A service of our own the API cannot work without
 */
export type HealthPartType = (typeof HEALTH_PARTS)[number];
