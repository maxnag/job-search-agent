import { CheckIcon, Group } from '@mantine/core';

/**
 * The check of a picked option, as Mantine draws it in a list it renders itself: a dim check the size of the text
 *
 * @type {React.CSSProperties}
 */
const CHECK_STYLE: React.CSSProperties = { opacity: 0.4, width: '0.8em', minWidth: '0.8em', height: '0.8em' };

/**
 * Props of an option of a list of choices
 */
interface ICheckedOptionProps {
  /**
   * The option is picked
   *
   * @var {boolean | undefined}
   */
  readonly checked: boolean | undefined;

  /**
   * What the option shows
   *
   * @var {React.ReactNode}
   */
  readonly children: React.ReactNode;
}

/**
 * An option drawn by a `renderOption` of its own, with the check a picked option has in every other list — Mantine
 * draws the check only for the options it renders itself
 *
 * @param {ICheckedOptionProps} props
 *
 * @returns {React.JSX.Element}
 */
export function CheckedOption({ checked, children }: Readonly<ICheckedOptionProps>): React.JSX.Element {
  return (
    <Group gap="xs" wrap="nowrap" w="100%">
      {checked ? <CheckIcon style={CHECK_STYLE} /> : null}
      {children}
    </Group>
  );
}
