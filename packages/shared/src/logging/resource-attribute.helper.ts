/**
 * A resource attribute of `OTEL_RESOURCE_ATTRIBUTES` (`key=value,key=value`): the environment and the project of the
 * process for a tool that does not read the variable itself, Sentry
 *
 * @param {string | undefined} attributes The value of `OTEL_RESOURCE_ATTRIBUTES`
 * @param {string} name `deployment.environment.name`, `service.namespace`
 *
 * @returns {string | undefined}
 */
export function resourceAttribute(attributes: string | undefined, name: string): string | undefined {
  for (const pair of (attributes ?? '').split(',')) {
    const [key = '', ...value] = pair.split('=');

    if (key.trim() === name) {
      return decodeURIComponent(value.join('=').trim());
    }
  }

  return undefined;
}
