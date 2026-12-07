
import { db } from '../db/database';

import type {
  Money,
  InvestmentValuation,
  Transaction,
} from '../db/types';

import {
  isValidMoney,
  sumMoney,
  calculatePercentage,
} from '../utils/money';

import {
  today,
  parseDate,
} from '../utils/dates';

import {
  getAccount,
  getAccountBalance,
  getAccountTransactions,
  getAccounts,
} from './accounts';

import { ensureMonthIsOpen } from './transactions';

export interface InvestmentSummary {
  accountId: string;
  accountName: string;
  initialValue: Money;
  totalContributions: Money;
  totalWithdrawals: Money;
  netContributions: Money;
  currentValue: Money;
  totalValuationChange: Money;
  otherBalanceChanges: Money;
  returnPercentage: number | null;
  lastValuationDate?: string;
  archived: boolean;
}

export interface UpdateInvestmentValueInput {
  accountId: string;
  marketValue: Money;
  note?: string;
}

export async function getInvestmentHistory(
  accountId: string,
): Promise<InvestmentValuation[]> {
  const valuations = await db.investmentValuations
    .where('accountId')
    .equals(accountId)
    .toArray();

  return valuations.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export async function getInvestmentSummary(
  accountId: string,
): Promise<InvestmentSummary> {
  return db.transaction(
    'r',
    [
      db.accounts,
      db.transactions,
      db.investmentValuations,
    ],
    async () => {
      const account = await getAccount(accountId);

      if (account.type !== 'investment') {
        throw new Error(
          'Account is not an investment account',
        );
      }

      const transactions =
        await getAccountTransactions(accountId);

      const currentValue =
        await getAccountBalance(accountId);

      const totalContributions = sumMoney(
        transactions
          .filter(
            item =>
              item.type === 'transfer' &&
              item.toAccountId === accountId,
          )
          .map(item => item.amount),
      );

      const totalWithdrawals = sumMoney(
        transactions
          .filter(
            item =>
              item.type === 'transfer' &&
              item.accountId === accountId,
          )
          .map(item => item.amount),
      );

      const netContributions = sumMoney([
        account.initialBalance,
        totalContributions,
        -totalWithdrawals,
      ]);

      const totalValuationChange = sumMoney(
        transactions
          .filter(
            item =>
              item.type === 'investment_valuation',
          )
          .map(item => item.amount),
      );

      const otherBalanceChanges = sumMoney([
        currentValue,
        -netContributions,
        -totalValuationChange,
      ]);

      const returnPercentage =
        netContributions > 0 &&
        totalWithdrawals === 0 &&
        otherBalanceChanges === 0
          ? calculatePercentage(
              totalValuationChange,
              netContributions,
            )
          : null;

      const history =
        await getInvestmentHistory(accountId);

      return {
        accountId: account.id,
        accountName: account.name,
        initialValue: account.initialBalance,
        totalContributions,
        totalWithdrawals,
        netContributions,
        currentValue,
        totalValuationChange,
        otherBalanceChanges,
        returnPercentage,
        lastValuationDate: history[0]?.date,
        archived: account.archived,
      };
    },
  );
}

export async function getInvestments(
  includeArchived = false,
): Promise<InvestmentSummary[]> {
  return db.transaction(
    'r',
    [
      db.accounts,
      db.transactions,
      db.investmentValuations,
    ],
    async () => {
      const accounts = await getAccounts(
        includeArchived,
      );

      const investmentAccounts = accounts.filter(
        item => item.type === 'investment',
      );

      return Promise.all(
        investmentAccounts.map(item =>
          getInvestmentSummary(item.id),
        ),
      );
    },
  );
}

export async function updateInvestmentValue(
  input: UpdateInvestmentValueInput,
): Promise<InvestmentValuation | undefined> {
  if (
    !isValidMoney(input.marketValue) ||
    input.marketValue < 0
  ) {
    throw new Error('Invalid investment value');
  }

  return db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.investmentValuations,
      db.budgets,
    ],
    async () => {
      const account = await getAccount(
        input.accountId,
      );

      if (account.type !== 'investment') {
        throw new Error(
          'Account is not an investment account',
        );
      }

      if (account.archived) {
        throw new Error('Account is archived');
      }

      const date = today();

      parseDate(date);

      await ensureMonthIsOpen(date);

      const currentValue =
        await getAccountBalance(account.id);

      const difference = sumMoney([
        input.marketValue,
        -currentValue,
      ]);

      if (difference === 0) {
        return undefined;
      }

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: 'investment_valuation',
        amount: difference,
        accountId: account.id,
        date,
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      const valuation: InvestmentValuation = {
        id: crypto.randomUUID(),
        accountId: account.id,
        marketValue: input.marketValue,
        transactionId: transaction.id,
        date,
        note: input.note?.trim(),
        createdAt: now,
      };

      await db.transactions.add(transaction);

      await db.investmentValuations.add(
        valuation,
      );

      return valuation;
    },
  );
}

export async function deleteInvestmentValuation(
  valuationId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.investmentValuations,
      db.budgets,
    ],
    async () => {
      const valuation =
        await db.investmentValuations.get(
          valuationId,
        );

      if (!valuation) {
        throw new Error('Valuation not found');
      }

      const account = await getAccount(
        valuation.accountId,
      );

      if (account.archived) {
        throw new Error('Account is archived');
      }

      await ensureMonthIsOpen(valuation.date);

      const history = await getInvestmentHistory(
        valuation.accountId,
      );

      if (history[0]?.id !== valuationId) {
        throw new Error(
          'Only the latest valuation can be deleted',
        );
      }

      const transaction = await db.transactions.get(
        valuation.transactionId,
      );

      if (
        !transaction ||
        transaction.type !== 'investment_valuation' ||
        transaction.accountId !== valuation.accountId
      ) {
        throw new Error(
          'Invalid valuation transaction',
        );
      }

      const transactions =
        await getAccountTransactions(account.id);

      const hasLaterTransactions =
        transactions.some(
          item =>
            item.id !== transaction.id &&
            (
              item.date > transaction.date ||
              (
                item.date === transaction.date &&
                item.createdAt >= transaction.createdAt
              )
            ),
        );

      if (hasLaterTransactions) {
        throw new Error(
          'Later transactions exist. Update the current value instead.',
        );
      }

      await db.transactions.delete(
        valuation.transactionId,
      );

      await db.investmentValuations.delete(
        valuationId,
      );
    },
  );
}

export async function getInvestmentTotals():
  Promise<{
    totalInitialValue: Money;
    totalContributions: Money;
    totalWithdrawals: Money;
    totalNetContributions: Money;
    totalCurrentValue: Money;
    totalValuationChange: Money;
    totalOtherBalanceChanges: Money;
    accountCount: number;
  }> {
  const investments = await getInvestments(true);

  return {
    totalInitialValue: sumMoney(
      investments.map(item => item.initialValue),
    ),

    totalContributions: sumMoney(
      investments.map(item => item.totalContributions),
    ),

    totalWithdrawals: sumMoney(
      investments.map(item => item.totalWithdrawals),
    ),

    totalNetContributions: sumMoney(
      investments.map(item => item.netContributions),
    ),

    totalCurrentValue: sumMoney(
      investments.map(item => item.currentValue),
    ),

    totalValuationChange: sumMoney(
      investments.map(item => item.totalValuationChange),
    ),

    totalOtherBalanceChanges: sumMoney(
      investments.map(item => item.otherBalanceChanges),
    ),

    accountCount: investments.filter(
      item => !item.archived,
    ).length,
  };
}
