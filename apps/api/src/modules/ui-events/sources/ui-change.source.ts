import type { Observable } from 'rxjs';

import type { IUIChange } from '@job-agent/shared';

/**
 * Injection token of the source of data changes; the module binds it to the one the application uses
 */
export abstract class UIChangeSource {
  /**
   * Every change as it comes, for every scope; it never completes
   *
   * @var {Observable<IUIChange>}
   */
  abstract readonly changes$: Observable<IUIChange>;
}
