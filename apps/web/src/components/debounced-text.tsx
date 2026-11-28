'use client';

import { TextInput } from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { IconSearch } from '@tabler/icons-react';
import { useState } from 'react';

/**
 * Pause after the last key press before a text filter is applied, in milliseconds
 *
 * @type {number}
 */
const TEXT_DELAY_MS = 400;

/**
 * Props of a text filter
 */
interface IDebouncedTextProps {
  /**
   * Size of the field
   *
   * @var {'xs' | 'sm'}
   */
  readonly size: 'xs' | 'sm';

  /**
   * Label
   *
   * @var {string}
   */
  readonly label: string;

  /**
   * Hint inside the empty field
   *
   * @var {string}
   */
  readonly placeholder: string;

  /**
   * The value in the address
   *
   * @var {string | undefined}
   */
  readonly value: string | undefined;

  /**
   * Apply a new value; undefined clears the filter
   *
   * @var {(value: string | undefined) => void}
   */
  readonly onApply: (value: string | undefined) => void;
}

/**
 * A text filter that applies itself a moment after the owner stops typing. It keeps its own text while typing and
 * takes the value of the address again when the address changes from elsewhere — a reset, the back button
 *
 * @param {IDebouncedTextProps} props
 *
 * @returns {React.JSX.Element}
 */
export function DebouncedText({ size, label, placeholder, value, onApply }: Readonly<IDebouncedTextProps>): React.JSX.Element {
  const [text, setText] = useState(value ?? '');
  const [applied, setApplied] = useState(value);
  const apply = useDebouncedCallback((next: string) => {
    onApply(next.trim() || undefined);
  }, TEXT_DELAY_MS);

  if (applied !== value) {
    setApplied(value);
    setText(value ?? '');
  }

  return (
    <TextInput
      size={size}
      label={label}
      placeholder={placeholder}
      value={text}
      leftSection={<IconSearch size={16} />}
      onChange={event => {
        setText(event.currentTarget.value);
        apply(event.currentTarget.value);
      }}
    />
  );
}
