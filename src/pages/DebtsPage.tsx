
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  HandCoins,
  Pencil,
  Trash2,
} from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  IconButton,
  MoneyDisplay,
  MoneyInput,
  ProgressBar,
  Input,
  Select,
  Textarea,
  Modal,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
  ConfirmDialog,
} from '../components';

import {
  useLanguage,
  getCategoryName,
  getRecurrenceName,
} from '../i18n';

import type {
  DebtDirection,
  Recurrence,
} from '../db/types';

import {
  getDebts,
  createDebt,
  updateDebt,
  increaseDebt,
  recordDebtPayment,
  getDebtMovements,
  deleteDebt,
} from '../services/debts';

import type {
  DebtSummary,
} from '../services/debts';

import { getAccounts } from '../services/accounts';
import { getMainCategories } from '../services/categories';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

import {
  today,
  formatDate,
} from '../utils/dates';

type Editor =
  | 'create'
  | 'edit'
  | 'increase'
  | 'payment'
  | null;

interface DebtsPageProps {
  direction: DebtDirection;
  onBack: () => void;
}

const frequencies: Recurrence[] = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
];

export function DebtsPage({
  direction,
  onBack,
}: DebtsPageProps) {
  const { t, language } = useLanguage();

  const [showSettled, setShowSettled] =
    useState(false);

  const [editor, setEditor] =
    useState<Editor>(null);

  const [selected, setSelected] =
    useState<DebtSummary>();

  const [historyId, setHistoryId] =
    useState<string>();

  const [deleting, setDeleting] =
    useState<DebtSummary>();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [remaining, setRemaining] = useState('');
  const [existing, setExisting] = useState(true);
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(today());
  const [dueDate, setDueDate] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [interestAmount, setInterestAmount] = useState('0');
  const [interestCategoryId, setInterestCategoryId] = useState('');
  const [installment, setInstallment] = useState('');
  const [frequency, setFrequency] =
    useState<Recurrence>('monthly');

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = useLiveQuery(
    async () => {
      const [debts, accounts, categories] =
        await Promise.all([
          getDebts(direction, true),
          getAccounts(),
          getMainCategories(),
        ]);

      return { debts, accounts, categories };
    },
    [direction],
  );

  const movements = useLiveQuery(
    () => historyId
      ? getDebtMovements(historyId)
      : Promise.resolve([]),
    [historyId],
  );

  const payable = direction === 'payable';

  const paymentLabel = payable
    ? t('payDebt')
    : t('collectDebt');

  function openEditor(
    mode: Editor,
    debt?: DebtSummary,
  ) {
    setSelected(debt);
    setName(debt?.personName ?? '');
    setAmount(
      mode === 'payment' && debt
        ? formatMoneyInput(debt.remaining)
        : '',
    );
    setRemaining('');
    setExisting(true);
    setAccountId('');
    setDate(today());
    setDueDate(debt?.dueDate ?? '');
    setInterestRate(
      debt?.interestRate !== undefined
        ? String(debt.interestRate)
        : '',
    );
    setInterestAmount('0');
    setInterestCategoryId('');
    setInstallment(
      debt?.installmentAmount
        ? formatMoneyInput(
          debt.installmentAmount,
        )
        : '',
    );
    setFrequency(
      debt?.installmentFrequency ?? 'monthly',
    );
    setNote(
      mode === 'edit' ? debt?.note ?? '' : '',
    );
    setError('');
    setHistoryId(undefined);
    setEditor(mode);
  }

  async function handleSave() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const terms = {
        interestRate: interestRate.trim()
          ? Number(
            interestRate.replace(',', '.'),
          )
          : undefined,
        dueDate: dueDate || undefined,
        installmentAmount: installment.trim()
          ? toCents(installment)
          : undefined,
        installmentFrequency: installment.trim()
          ? frequency
          : undefined,
        note: note.trim() || undefined,
      };

      if (editor === 'create') {
        await createDebt({
          direction,
          personName: name,
          originalAmount: toCents(amount),
          existingDebt: existing,
          remainingAmount:
            existing && remaining.trim()
              ? toCents(remaining)
              : undefined,
          accountId: existing
            ? undefined
            : accountId,
          date,
          ...terms,
        });
      }

      if (editor === 'edit' && selected) {
        await updateDebt(selected.id, {
          personName: name,
          ...terms,
        });
      }

      if (editor === 'increase' && selected) {
        await increaseDebt({
          debtId: selected.id,
          accountId,
          amount: toCents(amount),
          date,
          note: note.trim() || undefined,
        });
      }

      if (editor === 'payment' && selected) {
        await recordDebtPayment({
          debtId: selected.id,
          accountId,
          principalAmount: toCents(amount),
          interestAmount: toCents(
            interestAmount || '0',
          ),
          interestCategoryId:
            interestCategoryId || undefined,
          date,
          note: note.trim() || undefined,
        });
      }

      setEditor(null);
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

  if (!data) return <LoadingState />;

  const total = data.debts.reduce(
    (sum, debt) => sum + debt.remaining,
    0,
  );

  const visibleDebts = data.debts.filter(
    debt => showSettled
      ? debt.status === 'settled'
      : debt.status === 'active',
  );

  const accountOptions = data.accounts.map(
    account => ({
      value: account.id,
      label: account.name,
    }),
  );

  const interestCategories = data.categories
    .filter(category =>
      category.type === (
        payable ? 'expense' : 'income'
      ),
    )
    .map(category => ({
      value: category.id,
      label: getCategoryName(
        category,
        language,
      ),
    }));

  const editorTitle =
    editor === 'create'
      ? t('addDebt')
      : editor === 'edit'
        ? t('editDebt')
        : editor === 'increase'
          ? t('increaseDebt')
          : paymentLabel;

  return (
    <>
      <PageHeader
        title={
          payable
            ? t('myDebts')
            : t('owedToMe')
        }
        onBack={onBack}
        action={
          <IconButton
            label={t('addDebt')}
            variant="primary"
            icon={<Plus size={24} />}
            onClick={() => openEditor('create')}
          />
        }
      />

      <Card
        variant="highlight"
        padding="large"
      >
        <div className="mf-stack">
          <span className="mf-hero-label">
            {t('outstandingAmount')}
          </span>

          <MoneyDisplay
            amount={total}
            size="hero"
          />
        </div>
      </Card>

      <div className="mf-filter-bar">
        <button
          type="button"
          className={`mf-filter-button ${
            !showSettled
              ? 'mf-filter-button--active'
              : ''
          }`}
          onClick={() => setShowSettled(false)}
        >
          {t('active')}
        </button>

        <button
          type="button"
          className={`mf-filter-button ${
            showSettled
              ? 'mf-filter-button--active'
              : ''
          }`}
          onClick={() => setShowSettled(true)}
        >
          {t('settled')}
        </button>
      </div>

      {visibleDebts.length === 0 && (
        <Card>
          <EmptyState
            title={t('noDebts')}
            icon={<HandCoins size={28} />}
            actionLabel={t('addDebt')}
            onAction={() => openEditor('create')}
          />
        </Card>
      )}

      {visibleDebts.map(debt => (
        <Card key={debt.id}>
          <div className="mf-stack">
            <div className="mf-row-between">
              <strong>{debt.personName}</strong>

              <IconButton
                label={t('edit')}
                icon={<Pencil size={17} />}
                onClick={() => openEditor(
                  'edit',
                  debt,
                )}
              />
            </div>

            <MoneyDisplay
              amount={debt.remaining}
              size="large"
              tone={payable ? 'negative' : 'positive'}
            />

            <ProgressBar
              value={debt.totalPaid}
              max={debt.totalBorrowed}
              label={t('totalPaid')}
            />

            <div className="mf-row-between">
              <span>{t('totalBorrowed')}</span>

              <MoneyDisplay
                amount={debt.totalBorrowed}
                size="small"
              />
            </div>

            <div className="mf-row-between">
              <span>{t('totalPaid')}</span>

              <MoneyDisplay
                amount={debt.totalPaid}
                size="small"
              />
            </div>

            {debt.dueDate && (
              <div className="mf-row-between">
                <span>{t('dueDate')}</span>

                <Badge
                  variant={
                    debt.dueDate < today() &&
                    debt.status === 'active'
                      ? 'error'
                      : 'neutral'
                  }
                >
                  {formatDate(debt.dueDate)}
                </Badge>
              </div>
            )}

            {debt.installmentAmount && (
              <div className="mf-row-between">
                <span>{t('installmentAmount')}</span>

                <MoneyDisplay
                  amount={debt.installmentAmount}
                  size="small"
                />
              </div>
            )}

            {debt.interestRate !== undefined && (
              <div className="mf-row-between">
                <span>{t('interestRate')}</span>
                <strong>{debt.interestRate}%</strong>
              </div>
            )}

            <div className="mf-button-row">
              <Button
                variant="secondary"
                size="small"
                onClick={() => openEditor(
                  'increase',
                  debt,
                )}
              >
                {t('increaseDebt')}
              </Button>

              {debt.status === 'active' && (
                <Button
                  size="small"
                  onClick={() => openEditor(
                    'payment',
                    debt,
                  )}
                >
                  {paymentLabel}
                </Button>
              )}
            </div>

            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                setHistoryId(debt.id);
              }}
            >
              {t('debtHistory')}
            </Button>
          </div>
        </Card>
      ))}

      <Modal
        open={editor !== null}
        title={editorTitle}
        busy={busy}
        onClose={() => {
          if (!busy) setEditor(null);
        }}
        footer={
          <Button
            fullWidth
            loading={busy}
            onClick={() => void handleSave()}
          >
            {t('save')}
          </Button>
        }
      >
        <div className="mf-form">
          {(editor === 'create' ||
            editor === 'edit') && (
              <>
                <Input
                  label={t('personName')}
                  value={name}
                  onChange={event => {
                    setName(event.target.value);
                  }}
                  required
                />

                {editor === 'create' && (
                  <>
                    <Select
                      label={t('debts')}
                      value={
                        existing ? 'existing' : 'new'
                      }
                      options={[
                        {
                          value: 'existing',
                          label: t('existingDebt'),
                        },
                        {
                          value: 'new',
                          label: t('newDebt'),
                        },
                      ]}
                      onChange={event => {
                        setExisting(
                          event.target.value === 'existing',
                        );
                      }}
                    />

                    <MoneyInput
                      label={t('originalAmount')}
                      value={amount}
                      onChange={setAmount}
                      required
                    />

                    {existing && (
                      <MoneyInput
                        label={t('outstandingAmount')}
                        value={remaining}
                        onChange={setRemaining}
                      />
                    )}
                  </>
                )}

                <Input
                  label={t('dueDate')}
                  type="date"
                  value={dueDate}
                  onChange={event => {
                    setDueDate(event.target.value);
                  }}
                />

                <Input
                  label={t('interestRate')}
                  inputMode="decimal"
                  value={interestRate}
                  placeholder="0%"
                  onChange={event => {
                    setInterestRate(
                      event.target.value,
                    );
                  }}
                />

                <MoneyInput
                  label={t('installmentAmount')}
                  value={installment}
                  onChange={setInstallment}
                />

                {installment.trim() && (
                  <Select
                    label={t('installmentFrequency')}
                    value={frequency}
                    options={frequencies.map(
                      item => ({
                        value: item,
                        label: getRecurrenceName(
                          item,
                          language,
                        ),
                      }),
                    )}
                    onChange={event => {
                      setFrequency(
                        event.target.value as Recurrence,
                      );
                    }}
                  />
                )}
              </>
            )}

          {(editor === 'increase' ||
            editor === 'payment') && (
              <MoneyInput
                label={
                  editor === 'payment'
                    ? t('principalAmount')
                    : t('amount')
                }
                value={amount}
                onChange={setAmount}
                required
              />
            )}

          {editor === 'payment' && (
            <>
              <MoneyInput
                label={t('interestAmount')}
                value={interestAmount}
                onChange={setInterestAmount}
              />

              {Number(
                interestAmount.replace(',', '.'),
              ) > 0 && (
                <Select
                  label={t('interestCategory')}
                  value={interestCategoryId}
                  options={interestCategories}
                  placeholder={t('selectCategory')}
                  onChange={event => {
                    setInterestCategoryId(
                      event.target.value,
                    );
                  }}
                />
              )}
            </>
          )}

          {(editor === 'increase' ||
            editor === 'payment' ||
            (editor === 'create' && !existing)) && (
              <>
                <Select
                  label={t('account')}
                  value={accountId}
                  options={accountOptions}
                  placeholder={t('selectAccount')}
                  onChange={event => {
                    setAccountId(event.target.value);
                  }}
                  required
                />

                <Input
                  label={t('date')}
                  type="date"
                  max={today()}
                  value={date}
                  onChange={event => {
                    setDate(event.target.value);
                  }}
                />
              </>
            )}

          <Textarea
            label={t('note')}
            value={note}
            onChange={event => {
              setNote(event.target.value);
            }}
          />

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>

      <Modal
        open={historyId !== undefined}
        title={t('debtHistory')}
        onClose={() => setHistoryId(undefined)}
      >
        <div className="mf-stack">
          {!movements ? (
            <LoadingState />
          ) : movements.length === 0 ? (
            <EmptyState
              title={t('noTransactions')}
            />
          ) : (
            movements.map(movement => (
              <div
                key={movement.id}
                className="mf-row-between"
              >
                <div className="mf-grow">
                  <strong>
                    {movement.type === 'increase'
                      ? t('increaseDebt')
                      : paymentLabel}
                  </strong>

                  <p className="mf-muted-label">
                    {formatDate(movement.date)}
                  </p>

                  {movement.interestAmount > 0 && (
                    <p className="mf-muted-label">
                      {t('interestAmount')}:{' '}
                      <MoneyDisplay
                        amount={movement.interestAmount}
                        size="small"
                      />
                    </p>
                  )}
                </div>

                <MoneyDisplay
                  amount={movement.principalAmount}
                />
              </div>
            ))
          )}

          <Button
            variant="danger"
            icon={<Trash2 size={17} />}
            onClick={() => {
              setDeleting(
                data.debts.find(
                  debt => debt.id === historyId,
                ),
              );

              setHistoryId(undefined);
            }}
          >
            {t('delete')}
          </Button>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== undefined}
        title={t('delete')}
        message={t('confirmDelete')}
        danger
        onClose={() => setDeleting(undefined)}
        onConfirm={async () => {
          if (deleting) {
            await deleteDebt(deleting.id);
          }
        }}
      />
    </>
  );
}
