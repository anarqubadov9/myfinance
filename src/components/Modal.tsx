
import {
  useEffect,
  useId,
  useRef,
} from 'react';

import type { ReactNode } from 'react';

import { X } from 'lucide-react';

import { useLanguage } from '../i18n';

import { IconButton } from './IconButton';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  busy?: boolean;
}

export function Modal({
  open,
  title,
  subtitle,
  children,
  footer,
  onClose,
  busy = false,
}: ModalProps) {
  const { t } = useLanguage();

  const titleId = useId();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    }

    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow =
        previousOverflow;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="mf-modal"
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();

        if (!busy) onClose();
      }}
      onClick={event => {
        if (
          event.target === event.currentTarget &&
          !busy
        ) {
          onClose();
        }
      }}
    >
      <div className="mf-modal-inner">
        <header className="mf-modal-header">
          <div>
            <h2 id={titleId}>
              {title}
            </h2>

            {subtitle && (
              <p>{subtitle}</p>
            )}
          </div>

          <IconButton
            label={t('close')}
            icon={<X size={21} />}
            onClick={onClose}
            disabled={busy}
          />
        </header>

        <div className="mf-modal-body">
          {open ? children : null}
        </div>

        {footer && (
          <footer className="mf-modal-footer">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
