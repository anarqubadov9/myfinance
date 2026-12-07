
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react';

import {
  Modal,
  Button,
  MoneyInput,
  Select,
  Input,
  Textarea,
  Alert,
  LoadingState,
} from '../components';

import {
  useLanguage,
  getCategoryName,
} from '../i18n';

import type { Transaction } from '../db/types';

import {
  getAccounts,
  transferBetweenAccounts,
} from '../services/accounts';

import {
  getCategories,
} from '../services/categories';

import {
  createTransaction,
  updateTransaction,
} from '../services/transactions';

import { today } from '../utils/dates';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

type FormType =
  | 'income'
  | 'expense'
  | 'transfer';

interface TransactionFormProps {
  open: boolean;
  onClose: () => void;
  transaction?: Transaction;
}

export function TransactionForm(
  props: TransactionFormProps,
) {
  if (!props.open) return null;

  return (
    <TransactionFormContent
      key={props.transaction?.id ?? 'new'}
      {...props}
    />
  );
}

function TransactionFormContent({
  open,
  onClose,
  transaction,
}: TransactionFormProps) {
  const { t, language } = useLanguage();

  const [type, setType] = useState<FormType>(
    transaction?.type === 'income'
      ? 'income'
      : transaction?.type === 'transfer'
        ? 'transfer'
        : 'expense',
  );

  const [amount, setAmount] = useState(
    transaction
      ? formatMoneyInput(transaction.amount)
      : '',
  );

  const [accountId, setAccountId] = useState(
    transaction?.accountId ?? '',
  );

  const [toAccountId, setToAccountId] = useState(
    transaction?.toAccountId ?? '',
  );

  const [categoryId, setCategoryId] = useState(
    transaction?.categoryId ?? '',
  );

  const [subcategoryId, setSubcategoryId] =
    useState(transaction?.subcategoryId ?? '');

  const [date, setDate] = useState(
    transaction?.date ?? today(),
  );

  const [note, setNote] = useState(
    transaction?.note ?? '',
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = useLiveQuery(
    async () => {
      const [accounts, categories] =
        await Promise.all([
          getAccounts(),
          getCategories(),
        ]);

      return { accounts, categories };
    },
    [],
  );

  const sourceAccount = data?.accounts.find(
    account => account.id === accountId,
  );

  const destinationAccount = data?.accounts.find(
    account => account.id === toAccountId,
  );

  const transferCategoryType =
    destinationAccount?.type === 'savings' ||
    destinationAccount?.type === 'investment'
      ? destinationAccount.type
      : undefined;

  const requiresTransferCategory =
    type === 'transfer' &&
    transferCategoryType !== undefined &&
    sourceAccount !== undefined &&
    sourceAccount.type !== 'savings' &&
    sourceAccount.type !== 'investment';

  const categories =
    data?.categories.filter(category => {
      if (category.parentId) return false;

      if (type === 'transfer') {
        return (
          requiresTransferCategory &&
          category.type === transferCategoryType
        );
      }

      return category.type === type;
    }) ?? [];

  const subcategories =
    data?.categories.filter(
      category => category.parentId === categoryId,
    ) ?? [];

  function changeType(newType: FormType) {
    setType(newType);
    setCategoryId('');
    setSubcategoryId('');
    setToAccountId('');
    setError('');
  }

  async function handleSave() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const cents = toCents(amount);

      if (cents <= 0) {
        throw new Error(t('invalidAmount'));
      }

      if (!accountId) {
        throw new Error(t('selectAccount'));
      }

      if (type === 'transfer') {
        if (transaction) {
          throw new Error(t('unexpectedError'));
        }

        if (!toAccountId || accountId === toAccountId) {
          throw new Error(t('selectAccount'));
        }

        if (requiresTransferCategory && !categoryId) {
          throw new Error(t('selectCategory'));
        }

        await transferBetweenAccounts({
          fromAccountId: accountId,
          toAccountId,
          amount: cents,
          categoryId: requiresTransferCategory
            ? categoryId
            : undefined,
          date,
          note: note.trim() || undefined,
        });
      } else {
        if (!categoryId) {
          throw new Error(t('selectCategory'));
        }

        const input = {
          type,
          amount: cents,
          accountId,
          categoryId,
          subcategoryId:
            subcategoryId || undefined,
          date,
          note: note.trim() || undefined,
        };

        if (transaction) {
          await updateTransaction(
            transaction.id,
            input,
          );
        } else {
          await createTransaction(input);
        }
      }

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

  const accountOptions =
    data?.accounts.map(account => ({
      value: account.id,
      label: account.name,
    })) ?? [];

  return (
    <Modal
      open={open}
      title={
        transaction
          ? t('editTransaction')
          : t('newTransaction')
      }
      onClose={onClose}
      busy={busy}
      footer={
        <Button
          fullWidth
          loading={busy}
          disabled={!data}
          onClick={() => void handleSave()}
        >
          {t('save')}
        </Button>
      }
    >
      {!data ? (
        <LoadingState />
      ) : (
        <div className="mf-form">
          <div className="mf-type-selector">
            {([
              {
                value: 'expense',
                icon: ArrowUpRight,
              },
              {
                value: 'income',
                icon: ArrowDownLeft,
              },
              {
                value: 'transfer',
                icon: ArrowLeftRight,
              },
            ] as const)
              .filter(
                item =>
                  !transaction ||
                  item.value !== 'transfer',
              )
              .map(item => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={type === item.value}
                    className={[
                      'mf-type-option',
                      type === item.value
                        ? 'mf-type-option--active'
                        : '',
                    ].join(' ')}
                    onClick={() => {
                      changeType(item.value);
                    }}
                  >
                    <Icon size={22} />
                    {t(item.value)}
                  </button>
                );
              })}
          </div>

          <MoneyInput
            label={t('amount')}
            value={amount}
            onChange={setAmount}
            required
          />

          <Select
            label={
              type === 'transfer'
                ? t('fromAccount')
                : t('account')
            }
            options={accountOptions}
            placeholder={t('selectAccount')}
            value={accountId}
            required
            onChange={event => {
              setAccountId(event.target.value);

              if (type === 'transfer') {
                setToAccountId('');
                setCategoryId('');
              }
            }}
          />

          {type === 'transfer' && (
            <Select
              label={t('toAccount')}
              options={accountOptions.filter(
                account =>
                  account.value !== accountId,
              )}
              placeholder={t('selectAccount')}
              value={toAccountId}
              required
              onChange={event => {
                setToAccountId(event.target.value);
                setCategoryId('');
              }}
            />
          )}

          {(type !== 'transfer' ||
            requiresTransferCategory) && (
            <Select
              label={t('category')}
              options={categories.map(category => ({
                value: category.id,
                label: getCategoryName(
                  category,
                  language,
                ),
              }))}
              placeholder={t('selectCategory')}
              value={categoryId}
              required
              onChange={event => {
                setCategoryId(event.target.value);
                setSubcategoryId('');
              }}
            />
          )}

          {type !== 'transfer' &&
            subcategories.length > 0 && (
              <Select
                label={t('subcategory')}
                options={subcategories.map(
                  category => ({
                    value: category.id,
                    label: getCategoryName(
                      category,
                      language,
                    ),
                  }),
                )}
                placeholder={t('noSubcategory')}
                value={subcategoryId}
                onChange={event => {
                  setSubcategoryId(
                    event.target.value,
                  );
                }}
              />
            )}

          <Input
            label={t('date')}
            type="date"
            max={today()}
            value={date}
            required
            onChange={event => {
              setDate(event.target.value);
            }}
          />

          <Textarea
            label={`${t('note')} (${t('optional')})`}
            value={note}
            onChange={event => {
              setNote(event.target.value);
            }}
          />

          {data.accounts.length === 0 && (
            <Alert type="warning">
              {t('noAccounts')}
            </Alert>
          )}

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      )}
    </Modal>
  );
}
