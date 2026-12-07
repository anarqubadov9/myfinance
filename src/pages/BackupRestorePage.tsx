
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Download,
  Upload,
  ShieldCheck,
  Database,
} from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  Alert,
  Modal,
  ConfirmDialog,
  LoadingState,
} from '../components';

import { useLanguage } from '../i18n';

import type { BackupData } from '../db/types';

import {
  downloadBackup,
  confirmBackupSaved,
  getLastBackupDate,
  readBackupFile,
  restoreBackup,
} from '../services/backup';

interface BackupRestorePageProps {
  onBack: () => void;
}

export function BackupRestorePage({
  onBack,
}: BackupRestorePageProps) {
  const { language, t } = useLanguage();

  const tr = (az: string, en: string) =>
    language === 'az' ? az : en;

  const fileInput = useRef<HTMLInputElement>(null);

  const [backup, setBackup] =
    useState<BackupData>();

  const [fileName, setFileName] = useState('');
  const [previewOpen, setPreviewOpen] =
    useState(false);

  const [confirmRestore, setConfirmRestore] =
    useState(false);

  const [confirmSaved, setConfirmSaved] =
    useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const data = useLiveQuery(async () => ({
    lastBackup: await getLastBackupDate(),
  }), []);

  function displayDate(value: string) {
    return new Intl.DateTimeFormat(
      language === 'az' ? 'az-AZ' : 'en-GB',
      {
        dateStyle: 'medium',
        timeStyle: 'short',
      },
    ).format(new Date(value));
  }

  async function handleDownload() {
    if (busy) return;

    setBusy(true);
    setError('');
    setSuccess('');

    try {
      await downloadBackup();
      setConfirmSaved(true);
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

  async function handleSaved() {
    await confirmBackupSaved();

    setConfirmSaved(false);

    setSuccess(
      tr(
        'Ehtiyat nüsxənin saxlanması təsdiqləndi.',
        'Backup saving confirmed.',
      ),
    );
  }

  async function handleFile(file: File) {
    if (busy) return;

    setBusy(true);
    setError('');
    setSuccess('');
    setBackup(undefined);

    try {
      const result = await readBackupFile(file);

      setBackup(result);
      setFileName(file.name);
      setPreviewOpen(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);

      if (fileInput.current) {
        fileInput.current.value = '';
      }
    }
  }

  async function handleRestore() {
    if (!backup || busy) return;

    setBusy(true);
    setError('');
    setSuccess('');

    try {
      await restoreBackup(backup, true);

      setConfirmRestore(false);
      setBackup(undefined);
      setPreviewOpen(false);

      setSuccess(
        tr(
          'Məlumatlar uğurla bərpa edildi.',
          'Data restored successfully.',
        ),
      );
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : t('unexpectedError');

      setError(message);
      throw new Error(message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <LoadingState />;

  return (
    <>
      <PageHeader
        title={tr(
          'Ehtiyat nüsxə və bərpa',
          'Backup and restore',
        )}
        onBack={onBack}
      />

      <Card variant="highlight">
        <div className="mf-stack">
          <ShieldCheck size={30} />

          <strong>
            {tr(
              'Məlumatlarının təhlükəsizliyi',
              'Keep your data safe',
            )}
          </strong>

          <p className="mf-backup-description">
            {tr(
              'MyFinance məlumatlarını cihazında saxlayır. Ehtiyat nüsxə yaradaraq məlumat itkisi riskini azalda bilərsən.',
              'MyFinance stores data on your device. Creating backups reduces the risk of data loss.',
            )}
          </p>

          <div className="mf-row-between">
            <span>
              {tr('Son ehtiyat nüsxə', 'Last backup')}
            </span>

            <strong>
              {data.lastBackup
                ? displayDate(data.lastBackup)
                : tr('Heç vaxt', 'Never')}
            </strong>
          </div>
        </div>
      </Card>

      {success && (
        <Alert type="success">{success}</Alert>
      )}

      {error && (
        <Alert type="error">{error}</Alert>
      )}

      <Card>
        <div className="mf-stack">
          <div className="mf-row">
            <span className="mf-menu-icon">
              <Download size={23} />
            </span>

            <strong>
              {tr(
                'Ehtiyat nüsxə yarat',
                'Create backup',
              )}
            </strong>
          </div>

          <p className="mf-backup-description">
            {tr(
              'Hesablar, əməliyyatlar, büdcələr, borclar, abunəliklər, kateqoriyalar və tənzimləmələr bir JSON faylında saxlanacaq.',
              'Accounts, transactions, budgets, debts, subscriptions, categories and settings will be saved in one JSON file.',
            )}
          </p>

          <Button
            fullWidth
            loading={busy}
            icon={<Download size={19} />}
            onClick={() => void handleDownload()}
          >
            {tr('Ehtiyat nüsxəni saxla', 'Save backup')}
          </Button>

          <Alert type="info">
            {tr(
              'Faylı iPhone-da Files və ya iCloud Drive bölməsində saxla. Həftədə ən azı bir dəfə ehtiyat nüsxə yaratmaq tövsiyə olunur.',
              'Save the file in Files or iCloud Drive on your iPhone. Creating a backup at least weekly is recommended.',
            )}
          </Alert>
        </div>
      </Card>

      <Card>
        <div className="mf-stack">
          <div className="mf-row">
            <span className="mf-menu-icon">
              <Upload size={23} />
            </span>

            <strong>
              {tr(
                'Məlumatları bərpa et',
                'Restore data',
              )}
            </strong>
          </div>

          <p className="mf-backup-description">
            {tr(
              'Əvvəl saxladığın MyFinance JSON faylını seç.',
              'Select a previously saved MyFinance JSON file.',
            )}
          </p>

          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            aria-label={tr(
              'Ehtiyat nüsxə faylı',
              'Backup file',
            )}
            onChange={event => {
              const file = event.target.files?.[0];

              if (file) {
                void handleFile(file);
              }
            }}
          />

          <Button
            fullWidth
            variant="secondary"
            disabled={busy}
            icon={<Upload size={19} />}
            onClick={() => fileInput.current?.click()}
          >
            {tr('Fayl seç', 'Choose file')}
          </Button>

          <Alert type="warning">
            {tr(
              'Bərpa zamanı mövcud məlumatların hamısı seçilmiş fayldakı məlumatlarla əvəz ediləcək.',
              'Restoring will replace all existing data with the contents of the selected file.',
            )}
          </Alert>
        </div>
      </Card>

      <Card>
        <div className="mf-stack">
          <div className="mf-row">
            <Database size={22} />

            <strong>
              {tr('Məxfilik', 'Privacy')}
            </strong>
          </div>

          <p className="mf-backup-description">
            {tr(
              'Maliyyə məlumatların GitHub-a göndərilmir. Ehtiyat nüsxə faylı şifrələnmir. Faylı etibarlı yerdə saxla və başqaları ilə paylaşma.',
              'Your financial data is not sent to GitHub. Backup files are not encrypted. Store them securely and do not share them.',
            )}
          </p>
        </div>
      </Card>

      <Modal
        open={previewOpen}
        title={tr('Ehtiyat nüsxənin məzmunu', 'Backup contents')}
        onClose={() => {
          setPreviewOpen(false);
          setBackup(undefined);
        }}
        footer={
          <Button
            fullWidth
            disabled={!backup}
            onClick={() => {
              setPreviewOpen(false);
              setConfirmRestore(true);
            }}
          >
            {tr('Bərpaya davam et', 'Continue to restore')}
          </Button>
        }
      >
        {backup && (
          <div className="mf-stack">
            <strong className="mf-backup-filename">
              {fileName}
            </strong>

            <p className="mf-muted-label">
              {displayDate(backup.exportedAt)}
            </p>

            {[
              [tr('Hesablar', 'Accounts'), backup.accounts.length],
              [tr('Kateqoriyalar', 'Categories'), backup.categories.length],
              [tr('Əməliyyatlar', 'Transactions'), backup.transactions.length],
              [tr('Büdcələr', 'Budgets'), backup.budgets.length],
              [tr('Büdcə bölgüləri', 'Budget allocations'), backup.budgetAllocations.length],
              [tr('Borclar', 'Debts'), backup.debts.length],
              [tr('Borc əməliyyatları', 'Debt movements'), backup.debtMovements.length],
              [tr('Abunəliklər', 'Subscriptions'), backup.subscriptions.length],
              [tr('Planlaşdırılan ödənişlər', 'Scheduled payments'), backup.scheduledPayments.length],
              [tr('İnvestisiya tarixçəsi', 'Investment valuations'), backup.investmentValuations.length],
              [tr('Ay bağlanmaları', 'Month closings'), backup.monthClosings.length],
            ].map(([label, count]) => (
              <div
                key={String(label)}
                className="mf-row-between"
              >
                <span>{label}</span>
                <strong>{count}</strong>
              </div>
            ))}

            <Alert type="success">
              {tr(
                'Fayl ilkin struktur yoxlamasından keçdi.',
                'The file passed the initial structure validation.',
              )}
            </Alert>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmRestore}
        title={tr(
          'Məlumatları bərpa et',
          'Restore data',
        )}
        message={tr(
          'Mövcud məlumatlar silinəcək və ehtiyat nüsxədəki məlumatlarla əvəz ediləcək. Davam etmək istəyirsən?',
          'Existing data will be deleted and replaced with the backup contents. Do you want to continue?',
        )}
        danger
        onClose={() => {
          if (!busy) {
            setConfirmRestore(false);
            setBackup(undefined);
          }
        }}
        onConfirm={handleRestore}
      />

      <ConfirmDialog
        open={confirmSaved}
        title={tr(
          'Fayl saxlanıldımı?',
          'Was the file saved?',
        )}
        message={tr(
          'JSON faylının cihazında saxlanıldığını yoxla və yalnız bundan sonra təsdiqlə.',
          'Check that the JSON file was saved on your device before confirming.',
        )}
        onClose={() => setConfirmSaved(false)}
        onConfirm={handleSaved}
      />
    </>
  );
}
