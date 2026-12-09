/**
 * Milliseconds in a day
 *
 * @type {number}
 */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long after a reply its application may be recorded: a confirmation comes the moment the form is sent, and the
 * owner presses *Applied* after it
 *
 * @type {number}
 */
export const APPLICATION_RECORD_GRACE_MS = DAY_MS;
