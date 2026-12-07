
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  Pencil,
  Trash2,
  ArrowLeftRight,
  ReceiptText,
} from 'lucide-react';

import {
  Card,
  PageHeader,
  IconButton,
  MonthPicker,
  MoneyDisplay,
  AppIcon,
  Input,
  EmptyState,
  LoadingState,
  ConfirmDialog,
  Modal,
  Button,
} from '../components';

import {
  useLanguage,
  getCategoryName,
  getTransactionTypeName,
} from '../i18n';

import type { Transaction } from '../db/types';

import {
  getTransactions,
  deleteTransaction,
} from '../services/transactions';

import { getAccounts } from '../services/accounts';

import {
  getCategories,
} from '../services/categories';

import {
  currentMonth,
  formatDate,
} from '../utils/dates';

import { TransactionForm } from './TransactionForm';

type Filter =
  | 'all'
  | 'income'
  | 'expense'
  | 'transfer';

interface TransactionsPageProps {
  onNewTransaction?: () => void;
}

export function TransactionsPage({
  onNewTransaction,
}: TransactionsPageProps) {
  const { t, language } = useLanguage();

  const [month, setMonth] =
    useState(currentMonth());

  const [filter, setFilter] =
    useState<Filter>('all');

  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] =
    useState(false);

  const [editing, setEditing] =
    useState<Transaction>();

  const [selected, setSelected] =
    useState<Transaction>();

  const [deleting, setDeleting] =
    useState<Transaction>();

  const data = useLiveQuery(
    async () => {
      const [transactions, accounts, categories] =
        await Promise.all([
          getTransactions({
            month,
            type: filter === 'all'
              ? undefined
              : filter,
          }),
          getAccounts(true),
          getCategories(true),
        ]);

      return {
        transactions,
        accounts,
        categories,
      };
    },
    [month, filter],
  );

  function accountName(id: string) {
    return data?.accounts.find(
      account => account.id === id,
    )?.name ?? '—';
  }

  function categoryName(id?: string) {
    const category = data?.categories.find(
      item => item.id === id,
    );

    return category
      ? getCategoryName(category, language)
      : '';
  }

  function transactionTitle(
    transaction: Transaction,
  ) {
    return (
      categoryName(transaction.categoryId) ||
      getTransactionTypeName(
        transaction.type,
        language,
      )
    );
  }

  function isLinked(transaction: Transaction) {
    return Boolean(
      transaction.debtId ||
      transaction.subscriptionId ||
      transaction.scheduledPaymentId ||
      transaction.monthClosingId ||
      transaction.type === 'investment_valuation',
    );
  }

  function canEdit(transaction: Transaction) {
    return (
      !isLinked(transaction) &&
      (
        transaction.type === 'income' ||
        transaction.type === 'expense'
      )
    );
  }

  function canDelete(transaction: Transaction) {
    return (
      !isLinked(transaction) &&
      [
        'income',
        'expense',
        'transfer',
        'adjustment',
      ].includes(transaction.type)
    );
  }

  function displayAmount(
    transaction: Transaction,
  ) {
    if (
      [
        'expense',
        'debt_given',
        'debt_repayment',
      ].includes(transaction.type)
    ) {
      return -transaction.amount;
    }

    return transaction.amount;
  }

  function openNewTransaction() {
    if (onNewTransaction) {
      onNewTransaction();
      return;
    }

    setEditing(undefined);
    setFormOpen(true);
  }

  const filtered =
    data?.transactions.filter(transaction => {
      const query = search.trim().toLowerCase();

      if (!query) return true;

      return [
        transactionTitle(transaction),
        transaction.note ?? '',
        accountName(transaction.accountId),
        transaction.toAccountId
          ? accountName(transaction.toAccountId)
          : '',
        categoryName(transaction.subcategoryId),
      ].some(value =>
        value.toLowerCase().includes(query),
      );
    }) ?? [];

  const groups = new Map<string, Transaction[]>();

  for (const transaction of filtered) {
    const group =
      groups.get(transaction.date) ?? [];

    group.push(transaction);
    groups.set(transaction.date, group);
  }

  return (
    <>
      <PageHeader
        title={t('transactions')}
        action={
          <IconButton
            label={t('newTransaction')}
            variant="primary"
            icon={<Plus size={24} />}
            onClick={openNewTransaction}
          />
        }
      />

      <MonthPicker
        month={month}
        onChange={setMonth}
      />

      <div className="mf-filter-bar">
        {([
          'all',
          'expense',
          'income',
          'transfer',
        ] as const).map(item => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            className={[
              'mf-filter-button',
              filter === item
                ? 'mf-filter-button--active'
                : '',
            ].join(' ')}
            onClick={() => setFilter(item)}
          >
            {t(item)}
          </button>
        ))}
      </div>

      <Input
        label={t('search')}
        type="search"
        placeholder={t('search')}
        value={search}
        onChange={event => {
          setSearch(event.target.value);
        }}
      />

      {!data ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={t('noTransactions')}
            icon={<ReceiptText size={28} />}
            actionLabel={t('newTransaction')}
            onAction={openNewTransaction}
          />
        </Card>
      ) : (
        Array.from(groups.entries()).map(
          ([date, transactions]) => (
            <section
              key={date}
              className="mf-stack"
            >
              <h2 className="mf-date-heading">
                {formatDate(date)}
              </h2>

              <Card padding="none">
                {transactions.map(transaction => {
                  const category =
                    data.categories.find(
                      item =>
                        item.id ===
                        transaction.categoryId,
                    );

                  const amount =
                    displayAmount(transaction);

                  return (
                    <button
                      key={transaction.id}
                      type="button"
                      className="mf-transaction-row"
                      onClick={() => {
                        setSelected(transaction);
                      }}
                    >
                      {transaction.type === 'transfer'
                        ? (
                          <span className="mf-menu-icon">
                            <ArrowLeftRight size={21} />
                          </span>
                        )
                        : (
                          <AppIcon
                            name={
                              category?.icon ??
                              'wallet'
                            }
                            color={
                              category?.color ??
                              '#78988A'
                            }
                            boxed
                          />
                        )}

                      <div className="mf-grow">
                        <strong>
                          {transactionTitle(
                            transaction,
                          )}
                        </strong>

                        <p className="mf-muted-label">
                          {accountName(
                            transaction.accountId,
                          )}

                          {transaction.toAccountId
                            ? ` → ${accountName(
                              transaction.toAccountId,
                            )}`
                            : ''}
                        </p>

                        {transaction.note && (
                          <p className="mf-muted-label">
                            {transaction.note}
                          </p>
                        )}
                      </div>

                      <MoneyDisplay
                        amount={amount}
                        tone={
                          transaction.type === 'transfer'
                            ? 'default'
                            : 'auto'
                        }
                        showPlus={
                          transaction.type !== 'transfer'
                        }
                      />
                    </button>
                  );
                })}
              </Card>
            </section>
          ),
        )
      )}

      <TransactionForm
        open={formOpen}
        transaction={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(undefined);
        }}
      />

      <Modal
        open={selected !== undefined}
        title={
          selected
            ? transactionTitle(selected)
            : t('details')
        }
        onClose={() => setSelected(undefined)}
      >
        {selected && (
          <div className="mf-stack">
            <MoneyDisplay
              amount={displayAmount(selected)}
              size="hero"
              tone={
                selected.type === 'transfer'
                  ? 'default'
                  : 'auto'
              }
            />

            <div className="mf-row-between">
              <span>{t('transactionType')}</span>

              <strong>
                {getTransactionTypeName(
                  selected.type,
                  language,
                )}
              </strong>
            </div>

            <div className="mf-row-between">
              <span>{t('date')}</span>

              <strong>
                {formatDate(selected.date)}
              </strong>
            </div>

            <div className="mf-row-between">
              <span>{t('account')}</span>

              <strong>
                {accountName(selected.accountId)}
              </strong>
            </div>

            {selected.toAccountId && (
              <div className="mf-row-between">
                <span>{t('toAccount')}</span>

                <strong>
                  {accountName(selected.toAccountId)}
                </strong>
              </div>
            )}

            {selected.categoryId && (
              <div className="mf-row-between">
                <span>{t('category')}</span>

                <strong>
                  {categoryName(selected.categoryId)}
                </strong>
              </div>
            )}

            {selected.subcategoryId && (
              <div className="mf-row-between">
                <span>{t('subcategory')}</span>

                <strong>
                  {categoryName(
                    selected.subcategoryId,
                  )}
                </strong>
              </div>
            )}

            {selected.note && (
              <p>{selected.note}</p>
            )}

            <div className="mf-button-row">
              {canEdit(selected) && (
                <Button
                  variant="secondary"
                  icon={<Pencil size={17} />}
                  onClick={() => {
                    setEditing(selected);
                    setSelected(undefined);
                    setFormOpen(true);
                  }}
                >
                  {t('edit')}
                </Button>
              )}

              {canDelete(selected) && (
                <Button
                  variant="danger"
                  icon={<Trash2 size={17} />}
                  onClick={() => {
                    setDeleting(selected);
                    setSelected(undefined);
                  }}
                >
                  {t('delete')}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleting !== undefined}
        title={t('delete')}
        message={t('confirmDelete')}
        danger
        onClose={() => setDeleting(undefined)}
        onConfirm={async () => {
          if (deleting) {
            await deleteTransaction(deleting.id);
          }
        }}
      />
    </>
  );
}
