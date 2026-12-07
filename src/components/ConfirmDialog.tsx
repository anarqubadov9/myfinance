
import { useState } from 'react';

import { useLanguage } from '../i18n';

import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useLanguage();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleConfirm() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      await onConfirm();
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);
    }
  }

  function handleClose() {
    if (busy) return;

    setError('');
    onClose();
  }

  return (
    <Modal
      open={open}
      title={title}
      onClose={handleClose}
      busy={busy}
      footer={
        <div className="mf-button-row">
          <Button
            variant="secondary"
            onClick={handleClose}
            disabled={busy}
            fullWidth
          >
            {t('cancel')}
          </Button>

          <Button
            variant={
              danger ? 'danger' : 'primary'
            }
            onClick={handleConfirm}
            loading={busy}
            fullWidth
          >
            {confirmLabel ?? t('confirm')}
          </Button>
        </div>
      }
    >
      <p className="mf-confirm-message">
        {message}
      </p>

      {error && (
        <div
          className="mf-alert mf-alert--error"
          role="alert"
        >
          {error}
        </div>
      )}
    </Modal>
  );
}
