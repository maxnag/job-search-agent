/**
 * Listeners of the state of the stream in this tab
 *
 * @type {Set<() => void>}
 */
const listeners = new Set<() => void>();

/**
 * The stream of data changes is lost in this tab — the API does not answer
 *
 * @type {boolean}
 */
let lost = false;

/**
 * State of the stream of data changes in this tab, for `useSyncExternalStore`: the tab with the stream and the tabs it
 * tells write it, the badge of the API reads it
 */
export const streamStateStore = {
  /**
   * Listen to the changes of the state
   *
   * @param {() => void} listener
   *
   * @returns {() => void} Stops listening
   */
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  },

  /**
   * The stream is lost
   *
   * @returns {boolean}
   */
  isLost: (): boolean => lost,

  /**
   * Set the state and tell the listeners when it changed
   *
   * @param {boolean} value
   *
   * @returns {void}
   */
  setLost: (value: boolean): void => {
    if (lost === value) {
      return;
    }

    lost = value;
    listeners.forEach(listener => listener());
  }
};
