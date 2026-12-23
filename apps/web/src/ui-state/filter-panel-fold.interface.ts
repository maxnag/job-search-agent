import type { UIDeviceEnum, UIFilterPanelEnum } from '@job-agent/shared';

/**
 * The fold of one filter panel: how it starts and what it is remembered under
 */
export interface IFilterPanelFold {
  /**
   * The panel the fold belongs to
   *
   * @var {UIFilterPanelEnum}
   */
  readonly panel: UIFilterPanelEnum;

  /**
   * The kind of screen the fold belongs to
   *
   * @var {UIDeviceEnum}
   */
  readonly device: UIDeviceEnum;

  /**
   * The panel starts open
   *
   * @var {boolean}
   */
  readonly opened: boolean;
}
