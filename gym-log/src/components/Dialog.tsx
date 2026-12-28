import { Button } from './Button';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  /** Forms sit near the top, clear of the keyboard; questions sit in the middle. */
  placement?: 'top' | 'center';
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ title, placement = 'top', onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${placement}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog element itself is only hit when the backdrop is pressed.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog__body">
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  children: ReactNode;
  action: string;
  destructive?: boolean;
  cancel?: string;
  onConfirm: () => void;
  onClose: () => void;
  /** An extra choice between the main action and cancelling. */
  secondary?: { label: string; onSelect: () => void } | undefined;
}

export function Confirm({
  title,
  children,
  action,
  destructive,
  cancel = 'Cancel',
  onConfirm,
  onClose,
  secondary,
}: ConfirmProps) {
  return (
    <Dialog title={title} placement="center" onClose={onClose}>
      <p>{children}</p>
      <div className="dialog__stack">
        <Button className={destructive ? 'button button--danger' : 'button'} onClick={onConfirm}>
          {action}
        </Button>
        {secondary && (
          <Button className="button button--quiet text-danger" onClick={secondary.onSelect}>
            {secondary.label}
          </Button>
        )}
        <Button className="button button--quiet" data-autofocus onClick={onClose}>
          {cancel}
        </Button>
      </div>
    </Dialog>
  );
}
