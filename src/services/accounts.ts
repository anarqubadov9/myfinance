
import { db } from '../db/database';

import type {
  Account,
  AccountType,
  Money,
  Transaction,
} from '../db/types';

import {
  isValidMoney,
  isPositiveMoney,
  sumMoney,
} from '../utils/money';

import { today, parseDate } from '../utils/dates';

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  initialBalance: Money;
  color?: string;
  icon?: string;
}

export async function createAccount(
  input: CreateAccountInput,
): Promise<Account> {
  const name = input.name.trim();

  if (!name) {
    throw new Error('Account name is required');
  }

  if (!isValidMoney(input.initialBalance)) {
    throw new Error('Invalid initial balance');
  }

  const now = new Date().toISOString();

  const account: Account = {
    id: crypto.randomUUID(),
    name,
    type: input.type,
    initialBalance: input.initialBalance,
    color: input.color ?? '#78988A',
    icon: input.icon ?? 'wallet',
    archived: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.accounts.add(account);

  return account;
}

export async function getAccounts(
  includeArchived = false,
): Promise<Account[]> {
  const accounts = await db.accounts.toArray();

  return accounts.filter(
    account => includeArchived || !account.archived,
  );
}

export async function getAccount(
  accountId: string,
): Promise<Account> {
  const account = await db.accounts.get(accountId);

  if (!account) {
    throw new Error('Account not found');
  }

  return account;
}

export async function updateAccount(
  accountId: string,
  changes: Partial<
    Pick<Account, 'name' | 'type' | 'color' | 'icon'>
  >,
): Promise<void> {
  await db.transaction(
    'rw',
    db.accounts,
    db.transactions,
    async () => {
      const account = await getAccount(accountId);

      if (changes.name !== undefined) {
        changes.name = changes.name.trim();

        if (!changes.name) {
          throw new Error('Account name is required');
        }
      }

      if (
        changes.type !== undefined &&
        changes.type !== account.type
      ) {
        const transactions =
          await getAccountTransactions(accountId);

        if (transactions.length > 0) {
          throw new Error(
            'Cannot change account type with transaction history',
          );
        }
      }

      await db.accounts.update(accountId, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export function getTransactionEffect(
  transaction: Transaction,
  accountId: string,
): Money {
  if (transaction.type === 'transfer') {
    if (transaction.accountId === accountId) {
      return -transaction.amount;
    }

    if (transaction.toAccountId === accountId) {
      return transaction.amount;
    }

    return 0;
  }

  if (transaction.accountId !== accountId) {
    return 0;
  }

  switch (transaction.type) {
    case 'income':
    case 'debt_received':
    case 'debt_collection':
      return transaction.amount;

    case 'expense':
    case 'debt_given':
    case 'debt_repayment':
      return -transaction.amount;

    case 'adjustment':
    case 'investment_valuation':
      return transaction.amount;

    default:
      return 0;
  }
}

export async function getAccountTransactions(
  accountId: string,
): Promise<Transaction[]> {
  const outgoing = await db.transactions
    .where('accountId')
    .equals(accountId)
    .toArray();

  const incoming = await db.transactions
    .where('toAccountId')
    .equals(accountId)
    .toArray();

  const unique = new Map<string, Transaction>();

  for (const transaction of [...outgoing, ...incoming]) {
    unique.set(transaction.id, transaction);
  }

  return [...unique.values()].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export async function getAccountBalance(
  accountId: string,
): Promise<Money> {
  return db.transaction(
    'r',
    db.accounts,
    db.transactions,
    async () => {
      const account = await getAccount(accountId);

      const transactions =
        await getAccountTransactions(accountId);

      return sumMoney([
        account.initialBalance,
        ...transactions.map(transaction =>
          getTransactionEffect(transaction, accountId),
        ),
      ]);
    },
  );
}

export async function getAccountsWithBalances(
  includeArchived = false,
): Promise<Array<Account & { balance: Money }>> {
  return db.transaction(
    'r',
    db.accounts,
    db.transactions,
    async () => {
      const accounts = await getAccounts(includeArchived);

      return Promise.all(
        accounts.map(async account => ({
          ...account,
          balance: await getAccountBalance(account.id),
        })),
      );
    },
  );
}

export async function getTotalAssets(): Promise<Money> {
  const accounts = await getAccountsWithBalances(true);

  return sumMoney(
    accounts.map(account => account.balance),
  );
}

export async function adjustAccountBalance(
  accountId: string,
  newBalance: Money,
  note?: string,
): Promise<Transaction | undefined> {
  if (!isValidMoney(newBalance)) {
    throw new Error('Invalid balance');
  }

  return db.transaction(
    'rw',
    db.accounts,
    db.transactions,
    db.budgets,
    async () => {
      const account = await getAccount(accountId);

      if (account.archived) {
        throw new Error('Account is archived');
      }

      const date = today();

      const budget = await db.budgets
        .where('month')
        .equals(date.slice(0, 7))
        .first();

      if (budget?.status === 'closed') {
        throw new Error('Month is closed');
      }

      const currentBalance =
        await getAccountBalance(accountId);

      const difference = sumMoney([
        newBalance,
        -currentBalance,
      ]);

      if (difference === 0) {
        return undefined;
      }

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: 'adjustment',
        amount: difference,
        accountId,
        date,
        note: note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(transaction);

      return transaction;
    },
  );
}

export interface TransferInput {
  fromAccountId: string;
  toAccountId: string;
  amount: Money;
  categoryId?: string;
  date?: string;
  note?: string;
}

export async function transferBetweenAccounts(
  input: TransferInput,
): Promise<Transaction> {
  if (input.fromAccountId === input.toAccountId) {
    throw new Error('Accounts must be different');
  }

  if (!isPositiveMoney(input.amount)) {
    throw new Error('Invalid transfer amount');
  }

  const date = input.date ?? today();

  parseDate(date);

  if (date > today()) {
    throw new Error('Future transaction is not allowed');
  }

  return db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.categories,
      db.budgets,
    ],
    async () => {
      const fromAccount =
        await getAccount(input.fromAccountId);

      const toAccount =
        await getAccount(input.toAccountId);

      if (fromAccount.archived || toAccount.archived) {
        throw new Error('Account is archived');
      }

      const budget = await db.budgets
        .where('month')
        .equals(date.slice(0, 7))
        .first();

      if (budget?.status === 'closed') {
        throw new Error('Month is closed');
      }

      if (input.categoryId) {
        const category =
          await db.categories.get(input.categoryId);

        if (
          !category ||
          category.archived ||
          category.parentId ||
          (
            category.type !== 'savings' &&
            category.type !== 'investment'
          ) ||
          category.type !== toAccount.type ||
          fromAccount.type === toAccount.type
        ) {
          throw new Error('Invalid transfer category');
        }
      }

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: 'transfer',
        amount: input.amount,
        accountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        categoryId: input.categoryId,
        date,
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(transaction);

      return transaction;
    },
  );
}

export async function archiveAccount(
  accountId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    db.accounts,
    db.transactions,
    db.subscriptions,
    async () => {
      await getAccount(accountId);

      const balance =
        await getAccountBalance(accountId);

      if (balance !== 0) {
        throw new Error(
          'Account balance must be zero before archiving',
        );
      }

      const subscriptions = await db.subscriptions
        .where('accountId')
        .equals(accountId)
        .toArray();

      if (subscriptions.some(item => item.active)) {
        throw new Error(
          'Account has active subscriptions',
        );
      }

      await db.accounts.update(accountId, {
        archived: true,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function restoreAccount(
  accountId: string,
): Promise<void> {
  await getAccount(accountId);

  await db.accounts.update(accountId, {
    archived: false,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteAccount(
  accountId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.subscriptions,
      db.debtMovements,
      db.investmentValuations,
    ],
    async () => {
      await getAccount(accountId);

      const transactions =
        await getAccountTransactions(accountId);

      const balance =
        await getAccountBalance(accountId);

      const subscriptions = await db.subscriptions
        .where('accountId')
        .equals(accountId)
        .count();

      const debtMovements = await db.debtMovements
        .where('accountId')
        .equals(accountId)
        .count();

      const valuations = await db.investmentValuations
        .where('accountId')
        .equals(accountId)
        .count();

      if (
        transactions.length > 0 ||
        balance !== 0 ||
        subscriptions > 0 ||
        debtMovements > 0 ||
        valuations > 0
      ) {
        throw new Error(
          'Account has financial records and cannot be deleted',
        );
      }

      await db.accounts.delete(accountId);
    },
  );
}
