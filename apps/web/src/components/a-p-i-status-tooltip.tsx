import { Tooltip } from '@mantine/core';

/**
 * Props of the tooltip of the API badge
 */
interface IAPIStatusTooltipProps {
  /**
   * Lines of the tooltip, one under another
   *
   * @var {readonly string[]}
   */
  readonly lines: readonly string[];

  /**
   * The badge
   *
   * @var {React.ReactElement}
   */
  readonly children: React.ReactElement;
}

/**
 * Tooltip of the API badge: versions and uptime on hover, on a tap on a phone
 *
 * @param {IAPIStatusTooltipProps} props
 *
 * @returns {React.JSX.Element}
 */
export function APIStatusTooltip({ lines, children }: Readonly<IAPIStatusTooltipProps>): React.JSX.Element {
  return (
    <Tooltip
      label={lines.map(line => (
        <div key={line}>{line}</div>
      ))}
      events={{ hover: true, focus: true, touch: true }}
      withinPortal>
      {children}
    </Tooltip>
  );
}
