
import { db } from '../db/database';

import type {
  Money,
  Transaction,
} from '../db/types';

import { isPositiveMoney } from '../utils/money';

import {
  today,
  parseDate,
  getMonthKey,
  getMonthStart,
  getNextMonth,
} from '../utils/dates';

import { getAccount } from './accounts';

export interface TransactionInput {
  type: 'income' | 'expense';
  amount: Money;
  accountId: string;
  categoryId: string;
  subcategoryId?: string;
  date?: string;
  note?: string;
}

export async function ensureMonthIsOpen(
  date: string,
): Promise<void> {
  const month = getMonthKey(date);

  const budget = await db.budgets
    .where('month')
    .equals(month)
    .first();

  if (budget?.status === 'closed') {
    throw new Error('Month is closed');
  }
}

async function validateTransaction(
  input: TransactionInput,
): Promise<void> {
  if (
    input.type !== 'income' &&
    input.type !== 'expense'
  ) {
    throw new Error('Invalid transaction type');
  }

  if (!isPositiveMoney(input.amount)) {
    throw new Error('Invalid transaction amount');
  }

  const date = input.date ?? today();

  parseDate(date);

  if (date > today()) {
    throw new Error('Future transaction is not allowed');
  }

  await ensureMonthIsOpen(date);

  const account = await getAccount(input.accountId);

  if (account.archived) {
    throw new Error('Account is archived');
  }

  const category = await db.categories.get(
    input.categoryId,
  );

  if (!category || category.archived) {
    throw new Error('Invalid category');
  }

  if (category.parentId) {
    throw new Error('Main category is required');
  }

  if (category.type !== input.type) {
    throw new Error('Category type does not match');
  }

  if (input.subcategoryId) {
    const subcategory = await db.categories.get(
      input.subcategoryId,
    );

    if (
      !subcategory ||
      subcategory.archived ||
      subcategory.parentId !== category.id ||
      subcategory.type !== category.type
    ) {
      throw new Error('Invalid subcategory');
    }
  }
}

export async function createTransaction(
  input: TransactionInput,
): Promise<Transaction> {
  return db.transaction(
    'rw',
    [
      db.transactions,
      db.accounts,
      db.categories,
      db.budgets,
    ],
    async () => {
      await validateTransaction(input);

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: input.type,
        amount: input.amount,
        accountId: input.accountId,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId,
        date: input.date ?? today(),
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(transaction);

      return transaction;
    },
  );
}

export async function getTransaction(
  transactionId: string,
): Promise<Transaction> {
  const transaction = await db.transactions.get(
    transactionId,
  );

  if (!transaction) {
    throw new Error('Transaction not found');
  }

  return transaction;
}

export interface TransactionFilters {
  type?: Transaction['type'];
  accountId?: string;
  categoryId?: string;
  subcategoryId?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
}

export async function getTransactions(
  filters: TransactionFilters = {},
): Promise<Transaction[]> {
  let transactions: Transaction[];

  if (filters.month) {
    const start = getMonthStart(filters.month);

    const end = getMonthStart(
      getNextMonth(filters.month),
    );

    transactions = await db.transactions
      .where('date')
      .between(start, end, true, false)
      .toArray();
  } else {
    transactions = await db.transactions.toArray();
  }

  if (filters.type) {
    transactions = transactions.filter(
      item => item.type === filters.type,
    );
  }

  if (filters.accountId) {
    transactions = transactions.filter(
      item =>
        item.accountId === filters.accountId ||
        item.toAccountId === filters.accountId,
    );
  }

  if (filters.categoryId) {
    transactions = transactions.filter(
      item => item.categoryId === filters.categoryId,
    );
  }

  if (filters.subcategoryId) {
    transactions = transactions.filter(
      item =>
        item.subcategoryId === filters.subcategoryId,
    );
  }

  if (filters.startDate) {
    const startDate = filters.startDate;

    parseDate(startDate);

    transactions = transactions.filter(
      item => item.date >= startDate,
    );
  }

  if (filters.endDate) {
    const endDate = filters.endDate;

    parseDate(endDate);

    transactions = transactions.filter(
      item => item.date <= endDate,
    );
  }

  if (filters.search?.trim()) {
    const search = filters.search
      .trim()
      .toLocaleLowerCase();

    transactions = transactions.filter(
      item =>
        item.note
          ?.toLocaleLowerCase()
          .includes(search),
    );
  }

  return transactions.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

function isLinkedTransaction(
  transaction: Transaction,
): boolean {
  return Boolean(
    transaction.debtId ||
    transaction.subscriptionId ||
    transaction.scheduledPaymentId ||
    transaction.monthClosingId ||
    transaction.type === 'investment_valuation',
  );
}

export async function updateTransaction(
  transactionId: string,
  changes: Partial<TransactionInput>,
): Promise<Transaction> {
  return db.transaction(
    'rw',
    [
      db.transactions,
      db.accounts,
      db.categories,
      db.budgets,
    ],
    async () => {
      const existing = await getTransaction(
        transactionId,
      );

      if (isLinkedTransaction(existing)) {
        throw new Error(
          'Linked transaction must be edited in its original module',
        );
      }

      if (
        existing.type !== 'income' &&
        existing.type !== 'expense'
      ) {
        throw new Error(
          'Unsupported transaction type for editing',
        );
      }

      await ensureMonthIsOpen(existing.date);

      const categoryChanged =
        changes.categoryId !== undefined &&
        changes.categoryId !== existing.categoryId;

      const input: TransactionInput = {
        type: changes.type ?? existing.type,
        amount: changes.amount ?? existing.amount,
        accountId:
          changes.accountId ?? existing.accountId,
        categoryId:
          changes.categoryId ??
          existing.categoryId ??
          '',
        subcategoryId:
          'subcategoryId' in changes
            ? changes.subcategoryId
            : categoryChanged
              ? undefined
              : existing.subcategoryId,
        date: changes.date ?? existing.date,
        note:
          'note' in changes
            ? changes.note
            : existing.note,
      };

      await validateTransaction(input);

      const updated: Transaction = {
        ...existing,
        ...input,
        date: input.date ?? existing.date,
        note: input.note?.trim(),
        updatedAt: new Date().toISOString(),
      };

      await db.transactions.put(updated);

      return updated;
    },
  );
}

export async function deleteTransaction(
  transactionId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    db.transactions,
    db.budgets,
    async () => {
      const transaction = await getTransaction(
        transactionId,
      );

      if (isLinkedTransaction(transaction)) {
        throw new Error(
          'Linked transaction cannot be deleted directly',
        );
      }

      if (
        transaction.type !== 'income' &&
        transaction.type !== 'expense' &&
        transaction.type !== 'transfer' &&
        transaction.type !== 'adjustment'
      ) {
        throw new Error(
          'Transaction must be deleted in its original module',
        );
      }

      await ensureMonthIsOpen(transaction.date);

      await db.transactions.delete(transactionId);
    },
  );
}
