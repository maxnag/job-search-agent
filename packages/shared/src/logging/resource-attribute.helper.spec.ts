import { describe, expect, it } from 'vitest';

import { resourceAttribute } from './resource-attribute.helper.js';

const ATTRIBUTES = 'service.namespace=job-agent, deployment.environment.name=local,note=a%3Db=c';

describe('resourceAttribute', () => {
  it('reads one attribute of OTEL_RESOURCE_ATTRIBUTES', () => {
    expect(resourceAttribute(ATTRIBUTES, 'deployment.environment.name')).toBe('local');
  });

  it('decodes the value and keeps an equals sign inside it', () => {
    expect(resourceAttribute(ATTRIBUTES, 'note')).toBe('a=b=c');
  });

  it('gives nothing for a missing attribute or a missing variable', () => {
    expect(resourceAttribute(ATTRIBUTES, 'service.name')).toBeUndefined();
    expect(resourceAttribute(undefined, 'service.name')).toBeUndefined();
  });
});
