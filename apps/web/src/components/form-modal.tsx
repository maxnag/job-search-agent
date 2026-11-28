'use client';

import { Alert, Button, Modal } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

/**
 * Props of a button that opens a form in a window
 */
interface IFormModalProps {
  /**
   * Text of the button and the title of the window
   *
   * @var {{ button: string, title: string }}
   */
  readonly labels: { readonly button: string; readonly title: string };

  /**
   * Icon of the button
   *
   * @var {React.ReactNode}
   */
  readonly icon: React.ReactNode;

  /**
   * The request came from a phone: the window takes the whole screen
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * The form; it reports when it is busy sending, so the window cannot be closed and lose the answer
   *
   * @var {(onBusyChange: (busy: boolean) => void) => React.ReactNode}
   */
  readonly children: (onBusyChange: (busy: boolean) => void) => React.ReactNode;
}

/**
 * A button that opens a form in a window — the one way the web takes a new source or a new resume. The form is
 * mounted anew on every opening, so the window never shows the answer of the previous one. While the form is sending,
 * the window stays open and says to wait, and the browser asks before the tab is closed or reloaded
 *
 * @param {IFormModalProps} props
 *
 * @returns {React.JSX.Element}
 */
export function FormModal({ labels, icon, phone, children }: Readonly<IFormModalProps>): React.JSX.Element {
  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState(0);
  const [busy, setBusy] = useState(false);
  const t = useTranslations('common');

  useEffect(() => {
    if (!busy) {
      return undefined;
    }

    /**
     * Ask the browser to confirm leaving the page while the form is sending
     *
     * @param {BeforeUnloadEvent} event
     *
     * @returns {void}
     */
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  return (
    <>
      <Button
        size="xs"
        leftSection={icon}
        onClick={() => {
          setOpening(count => count + 1);
          setOpened(true);
        }}>
        {labels.button}
      </Button>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={labels.title}
        fullScreen={phone}
        centered
        closeOnClickOutside={!busy}
        closeOnEscape={!busy}
        withCloseButton={!busy}>
        {busy ? (
          <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />} mb="sm">
            {t('formBusy')}
          </Alert>
        ) : null}
        <div key={opening}>{children(setBusy)}</div>
      </Modal>
    </>
  );
}
