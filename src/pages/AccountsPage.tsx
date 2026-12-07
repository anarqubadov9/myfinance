
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  Pencil,
  Wallet,
  Archive,
  Trash2,
  RefreshCw,
  ArrowLeftRight,
} from 'lucide-react';

import {
  Card,
  PageHeader,
  Button,
  IconButton,
  MoneyDisplay,
  MoneyInput,
  Input,
  Select,
  Modal,
  Alert,
  Badge,
  AppIcon,
  IconPicker,
  ColorPicker,
  EmptyState,
  LoadingState,
  ConfirmDialog,
} from '../components';

import {
  useLanguage,
  getAccountTypeName,
  getTransactionTypeName,
} from '../i18n';

import type {
  Account,
  AccountType,
} from '../db/types';

import {
  getAccountsWithBalances,
  getAccountBalance,
  getAccountTransactions,
  createAccount,
  updateAccount,
  adjustAccountBalance,
  archiveAccount,
  restoreAccount,
  deleteAccount,
  getTransactionEffect,
} from '../services/accounts';

import {
  updateInvestmentValue,
} from '../services/investments';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

import { formatDate } from '../utils/dates';

type Editor =
  | 'create'
  | 'edit'
  | 'adjust'
  | 'valuation'
  | null;

type ConfirmAction =
  | 'archive'
  | 'restore'
  | 'delete'
  | null;

const accountTypes: AccountType[] = [
  'bank',
  'cash',
  'savings',
  'investment',
];

const defaultIcons: Record<AccountType, string> = {
  bank: 'landmark',
  cash: 'banknote',
  savings: 'piggy-bank',
  investment: 'chart-no-axes-combined',
};

interface AccountsPageProps {
  onNewTransaction?: () => void;
}

export function AccountsPage({
  onNewTransaction,
}: AccountsPageProps) {
  const { t, language } = useLanguage();

  const [showArchived, setShowArchived] =
    useState(false);

  const [selectedId, setSelectedId] =
    useState<string>();

  const [editor, setEditor] =
    useState<Editor>(null);

  const [confirmAction, setConfirmAction] =
    useState<ConfirmAction>(null);

  const [actionAccount, setActionAccount] =
    useState<Account>();

  const [name, setName] = useState('');

  const [type, setType] =
    useState<AccountType>('bank');

  const [amount, setAmount] = useState('0');

  const [color, setColor] =
    useState('#315C4C');

  const [icon, setIcon] =
    useState('landmark');

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accounts = useLiveQuery(
    () => getAccountsWithBalances(true),
    [],
  );

  const selectedData = useLiveQuery(
    async () => {
      if (!selectedId) return null;

      const [balance, transactions] =
        await Promise.all([
          getAccountBalance(selectedId),
          getAccountTransactions(selectedId),
        ]);

      return { balance, transactions };
    },
    [selectedId],
  );

  const selected = accounts?.find(
    account => account.id === selectedId,
  );

  function openEditor(
    mode: Editor,
    account?: Account,
    balance = 0,
  ) {
    setError('');
    setNote('');
    setActionAccount(account);
    setName(account?.name ?? '');
    setType(account?.type ?? 'bank');
    setColor(account?.color ?? '#315C4C');
    setIcon(account?.icon ?? 'landmark');

    setAmount(
      formatMoneyInput(
        mode === 'create' ? 0 : balance,
      ),
    );

    setSelectedId(undefined);
    setEditor(mode);
  }

  function closeEditor() {
    if (busy) return;

    setEditor(null);
    setError('');
  }

  async function handleSave() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      if (editor === 'create') {
        await createAccount({
          name: name.trim(),
          type,
          initialBalance: toCents(amount),
          color,
          icon,
        });
      }

      if (editor === 'edit' && actionAccount) {
        await updateAccount(actionAccount.id, {
          name: name.trim(),
          type,
          color,
          icon,
        });
      }

      if (editor === 'adjust' && actionAccount) {
        await adjustAccountBalance(
          actionAccount.id,
          toCents(amount),
          note.trim() || undefined,
        );
      }

      if (
        editor === 'valuation' &&
        actionAccount
      ) {
        await updateInvestmentValue({
          accountId: actionAccount.id,
          marketValue: toCents(amount),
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

  function requestAction(
    action: ConfirmAction,
    account: Account,
  ) {
    setActionAccount(account);
    setSelectedId(undefined);
    setConfirmAction(action);
  }

  async function handleConfirm() {
    if (!actionAccount) return;

    switch (confirmAction) {
      case 'archive':
        await archiveAccount(actionAccount.id);
        break;

      case 'restore':
        await restoreAccount(actionAccount.id);
        break;

      case 'delete':
        await deleteAccount(actionAccount.id);
        break;
    }
  }

  if (!accounts) return <LoadingState />;

  const visibleAccounts = accounts.filter(
    account => showArchived || !account.archived,
  );

  const totalBalance = accounts.reduce(
    (total, account) => total + account.balance,
    0,
  );

  const editorTitle =
    editor === 'create'
      ? t('addAccount')
      : editor === 'edit'
        ? t('editAccount')
        : editor === 'valuation'
          ? t('updateValue')
          : t('adjustBalance');

  return (
    <>
      <PageHeader
        title={t('accounts')}
        action={
          <IconButton
            label={t('addAccount')}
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
            {t('accountAssets')}
          </span>

          <MoneyDisplay
            amount={totalBalance}
            size="hero"
          />
        </div>
      </Card>

      <div className="mf-row-between">
        <h2 className="mf-section-title">
          {t('accounts')}
        </h2>

        <Button
          size="small"
          variant={
            showArchived ? 'primary' : 'outline'
          }
          onClick={() => {
            setShowArchived(value => !value);
          }}
        >
          {t('archived')}
        </Button>
      </div>

      {visibleAccounts.length === 0 && (
        <Card>
          <EmptyState
            title={t('noAccounts')}
            icon={<Wallet size={28} />}
            actionLabel={t('addAccount')}
            onAction={() => openEditor('create')}
          />
        </Card>
      )}

      {accountTypes.map(accountType => {
        const group = visibleAccounts.filter(
          account => account.type === accountType,
        );

        if (group.length === 0) return null;

        return (
          <section
            key={accountType}
            className="mf-stack"
          >
            <div className="mf-row-between">
              <h2 className="mf-section-title">
                {getAccountTypeName(
                  accountType,
                  language,
                )}
              </h2>

              <MoneyDisplay
                amount={group.reduce(
                  (total, account) =>
                    total + account.balance,
                  0,
                )}
              />
            </div>

            <Card padding="none">
              {group.map(account => (
                <button
                  key={account.id}
                  type="button"
                  className="mf-account-row"
                  onClick={() => {
                    setSelectedId(account.id);
                  }}
                >
                  <AppIcon
                    name={account.icon}
                    color={account.color}
                    boxed
                  />

                  <div className="mf-grow">
                    <strong>{account.name}</strong>

                    {account.archived && (
                      <p className="mf-muted-label">
                        {t('archived')}
                      </p>
                    )}
                  </div>

                  <MoneyDisplay
                    amount={account.balance}
                    tone={
                      account.balance < 0
                        ? 'negative'
                        : 'default'
                    }
                  />
                </button>
              ))}
            </Card>
          </section>
        );
      })}

      {onNewTransaction && (
        <Button
          fullWidth
          variant="secondary"
          icon={<ArrowLeftRight size={20} />}
          onClick={onNewTransaction}
        >
          {t('newTransaction')}
        </Button>
      )}

      <Modal
        open={selected !== undefined}
        title={selected?.name ?? t('account')}
        onClose={() => setSelectedId(undefined)}
      >
        {selected && selectedData ? (
          <div className="mf-stack">
            <div className="mf-account-detail">
              <AppIcon
                name={selected.icon}
                color={selected.color}
                size={30}
                boxed
                boxSize={64}
              />

              <span className="mf-muted-label">
                {t('currentBalance')}
              </span>

              <MoneyDisplay
                amount={selectedData.balance}
                size="hero"
                tone="auto"
              />

              <Badge>
                {getAccountTypeName(
                  selected.type,
                  language,
                )}
              </Badge>
            </div>

            {!selected.archived && (
              <>
                <Button
                  variant="secondary"
                  fullWidth
                  icon={<Pencil size={18} />}
                  onClick={() => openEditor(
                    'edit',
                    selected,
                    selectedData.balance,
                  )}
                >
                  {t('editAccount')}
                </Button>

                <Button
                  variant="outline"
                  fullWidth
                  icon={<RefreshCw size={18} />}
                  onClick={() => openEditor(
                    selected.type === 'investment'
                      ? 'valuation'
                      : 'adjust',
                    selected,
                    selectedData.balance,
                  )}
                >
                  {selected.type === 'investment'
                    ? t('updateValue')
                    : t('adjustBalance')}
                </Button>
              </>
            )}

            <hr className="mf-divider" />

            <h3 className="mf-section-title">
              {t('transactionHistory')}
            </h3>

            {selectedData.transactions.length === 0 ? (
              <EmptyState
                title={t('noTransactions')}
              />
            ) : (
              selectedData.transactions.map(
                transaction => (
                  <div
                    key={transaction.id}
                    className="mf-row-between"
                  >
                    <div className="mf-grow">
                      <strong>
                        {getTransactionTypeName(
                          transaction.type,
                          language,
                        )}
                      </strong>

                      <p className="mf-muted-label">
                        {formatDate(transaction.date)}
                      </p>

                      {transaction.note && (
                        <p className="mf-muted-label">
                          {transaction.note}
                        </p>
                      )}
                    </div>

                    <MoneyDisplay
                      amount={getTransactionEffect(
                        transaction,
                        selected.id,
                      )}
                      tone="auto"
                      showPlus
                    />
                  </div>
                ),
              )
            )}

            <hr className="mf-divider" />

            <Button
              variant="outline"
              fullWidth
              icon={<Archive size={18} />}
              onClick={() => requestAction(
                selected.archived
                  ? 'restore'
                  : 'archive',
                selected,
              )}
            >
              {selected.archived
                ? t('restore')
                : t('archive')}
            </Button>

            <Button
              variant="danger"
              fullWidth
              icon={<Trash2 size={18} />}
              onClick={() => requestAction(
                'delete',
                selected,
              )}
            >
              {t('delete')}
            </Button>
          </div>
        ) : (
          <LoadingState />
        )}
      </Modal>

      <Modal
        open={editor !== null}
        title={editorTitle}
        busy={busy}
        onClose={closeEditor}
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
                  label={t('accountName')}
                  value={name}
                  required
                  onChange={event => {
                    setName(event.target.value);
                  }}
                />

                <Select
                  label={t('accountType')}
                  value={type}
                  options={accountTypes.map(
                    accountType => ({
                      value: accountType,
                      label: getAccountTypeName(
                        accountType,
                        language,
                      ),
                    }),
                  )}
                  onChange={event => {
                    const newType =
                      event.target.value as AccountType;

                    setType(newType);
                    setIcon(defaultIcons[newType]);
                  }}
                />

                <div className="mf-stack">
                  <span className="mf-muted-label">
                    {t('color')}
                  </span>

                  <ColorPicker
                    label={t('color')}
                    value={color}
                    onChange={setColor}
                  />
                </div>

                <div className="mf-stack">
                  <span className="mf-muted-label">
                    {t('icon')}
                  </span>

                  <IconPicker
                    label={t('icon')}
                    value={icon}
                    color={color}
                    onChange={setIcon}
                  />
                </div>
              </>
            )}

          {editor !== 'edit' && (
            <MoneyInput
              label={
                editor === 'create'
                  ? t('initialBalance')
                  : editor === 'valuation'
                    ? t('marketValue')
                    : t('newBalance')
              }
              value={amount}
              onChange={setAmount}
            />
          )}

          {(editor === 'adjust' ||
            editor === 'valuation') && (
              <Input
                label={t('note')}
                value={note}
                onChange={event => {
                  setNote(event.target.value);
                }}
              />
            )}

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'delete'
            ? t('delete')
            : confirmAction === 'restore'
              ? t('restore')
              : t('archive')
        }
        message={
          confirmAction === 'delete'
            ? t('confirmDelete')
            : confirmAction === 'restore'
              ? language === 'az'
                ? 'Bu hesabı bərpa etmək istəyirsən?'
                : 'Do you want to restore this account?'
              : t('confirmArchive')
        }
        danger={confirmAction === 'delete'}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
