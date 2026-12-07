
import { db } from '../db/database';

import type {
  Money,
  MonthClosing,
  MonthlyBudget,
  Transaction,
} from '../db/types';

import {
  isValidMoney,
  sumMoney,
} from '../utils/money';

import {
  today,
  getMonthEnd,
  getNextMonth,
} from '../utils/dates';

import {
  requireBudget,
  getBudget,
  getBudgetSummary,
  createMonthlyBudget,
} from './budgets';

import {
  getAccount,
  getAccountBalance,
} from './accounts';

import { getTransactions } from './transactions';

export interface MonthClosingPreview {
  month: string;
  expectedIncome: Money;
  actualIncome: Money;
  carryOver: Money;
  totalExpenses: Money;
  totalSavings: Money;
  totalInvestments: Money;
  budgetRemaining: Money;
  remainingAmount: Money;
  debtCashFlow: Money;
  deficit: Money;
  distributableAmount: Money;
  status: 'open' | 'closed';
}

export interface CloseMonthInput {
  month: string;
  savingsAllocation: Money;
  investmentAllocation: Money;
  carryOverAllocation: Money;
  sourceAccountId?: string;
  savingsAccountId?: string;
  investmentAccountId?: string;
}

export async function getMonthClosingPreview(
  month: string,
): Promise<MonthClosingPreview> {
  return db.transaction(
    'r',
    [
      db.budgets,
      db.budgetAllocations,
      db.categories,
      db.transactions,
    ],
    async () => {
      const summary = await getBudgetSummary(month);

      const transactions = await getTransactions({
        month,
      });

      const debtCashFlow = sumMoney(
        transactions.map(item => {
          switch (item.type) {
            case 'debt_received':
            case 'debt_collection':
              return item.amount;

            case 'debt_given':
            case 'debt_repayment':
              return -item.amount;

            default:
              return 0;
          }
        }),
      );

      const remainingAmount = sumMoney([
        summary.actualIncome,
        summary.carryOver,
        -summary.totalExpenses,
        -summary.totalSavings,
        -summary.totalInvestments,
        debtCashFlow,
      ]);

      return {
        month,
        expectedIncome: summary.expectedIncome,
        actualIncome: summary.actualIncome,
        carryOver: summary.carryOver,
        totalExpenses: summary.totalExpenses,
        totalSavings: summary.totalSavings,
        totalInvestments: summary.totalInvestments,
        budgetRemaining: summary.remainingBudget,
        remainingAmount,
        debtCashFlow,
        deficit: Math.max(0, -remainingAmount),
        distributableAmount: Math.max(
          0,
          remainingAmount,
        ),
        status: summary.budget.status,
      };
    },
  );
}

export async function getMonthClosing(
  month: string,
): Promise<MonthClosing | undefined> {
  return db.monthClosings
    .where('month')
    .equals(month)
    .filter(item => item.status === 'closed')
    .first();
}

async function ensureNextBudget(
  month: string,
): Promise<MonthlyBudget> {
  const nextMonth = getNextMonth(month);

  const existing = await getBudget(nextMonth);

  if (existing) {
    return existing;
  }

  return createMonthlyBudget(nextMonth, 0);
}

export async function closeMonth(
  input: CloseMonthInput,
): Promise<MonthClosing> {
  const amounts = [
    input.savingsAllocation,
    input.investmentAllocation,
    input.carryOverAllocation,
  ];

  if (
    amounts.some(
      amount =>
        !isValidMoney(amount) ||
        amount < 0,
    )
  ) {
    throw new Error('Invalid closing allocation');
  }

  if (getMonthEnd(input.month) > today()) {
    throw new Error('Month has not ended yet');
  }

  return db.transaction(
    'rw',
    [
      db.budgets,
      db.budgetAllocations,
      db.categories,
      db.accounts,
      db.transactions,
      db.monthClosings,
    ],
    async () => {
      const budget = await requireBudget(
        input.month,
      );

      if (budget.status === 'closed') {
        throw new Error('Month is already closed');
      }

      const existing = await getMonthClosing(
        input.month,
      );

      if (existing) {
        throw new Error(
          'Month closing already exists',
        );
      }

      const preview =
        await getMonthClosingPreview(input.month);

      const totalAllocation = sumMoney(amounts);

      if (
        totalAllocation !==
        preview.distributableAmount
      ) {
        throw new Error(
          'Allocation must equal the remaining amount',
        );
      }

      const totalTransfer = sumMoney([
        input.savingsAllocation,
        input.investmentAllocation,
      ]);

      if (totalTransfer > 0) {
        if (!input.sourceAccountId) {
          throw new Error(
            'Source account is required',
          );
        }

        const source = await getAccount(
          input.sourceAccountId,
        );

        if (
          source.archived ||
          (
            source.type !== 'bank' &&
            source.type !== 'cash'
          )
        ) {
          throw new Error(
            'Invalid source account',
          );
        }

        const balance = await getAccountBalance(
          source.id,
        );

        if (balance < totalTransfer) {
          throw new Error(
            'Insufficient account balance',
          );
        }
      }

      const closingId = crypto.randomUUID();

      const now = new Date().toISOString();

      const date = today();

      const transactions: Transaction[] = [];

      if (input.savingsAllocation > 0) {
        if (!input.savingsAccountId) {
          throw new Error(
            'Savings account is required',
          );
        }

        const account = await getAccount(
          input.savingsAccountId,
        );

        if (
          account.archived ||
          account.type !== 'savings' ||
          account.id === input.sourceAccountId
        ) {
          throw new Error(
            'Invalid savings account',
          );
        }

        transactions.push({
          id: crypto.randomUUID(),
          type: 'transfer',
          amount: input.savingsAllocation,
          accountId: input.sourceAccountId!,
          toAccountId: account.id,
          monthClosingId: closingId,
          date,
          note: `Month closing: ${input.month}`,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (input.investmentAllocation > 0) {
        if (!input.investmentAccountId) {
          throw new Error(
            'Investment account is required',
          );
        }

        const account = await getAccount(
          input.investmentAccountId,
        );

        if (
          account.archived ||
          account.type !== 'investment' ||
          account.id === input.sourceAccountId
        ) {
          throw new Error(
            'Invalid investment account',
          );
        }

        transactions.push({
          id: crypto.randomUUID(),
          type: 'transfer',
          amount: input.investmentAllocation,
          accountId: input.sourceAccountId!,
          toAccountId: account.id,
          monthClosingId: closingId,
          date,
          note: `Month closing: ${input.month}`,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (transactions.length > 0) {
        const transactionBudget =
          await getBudget(date.slice(0, 7));

        if (transactionBudget?.status === 'closed') {
          throw new Error(
            'Transfer month is closed',
          );
        }

        await db.transactions.bulkAdd(
          transactions,
        );
      }

      if (input.carryOverAllocation > 0) {
        const nextBudget = await ensureNextBudget(
          input.month,
        );

        if (nextBudget.status === 'closed') {
          throw new Error(
            'Next month is already closed',
          );
        }

        await db.budgets.update(nextBudget.id, {
          carryOver: sumMoney([
            nextBudget.carryOver,
            input.carryOverAllocation,
          ]),
          updatedAt: now,
        });
      }

      const closing: MonthClosing = {
        id: closingId,
        budgetId: budget.id,
        month: input.month,
        actualIncome: preview.actualIncome,
        totalExpenses: preview.totalExpenses,
        totalSavings: preview.totalSavings,
        totalInvestments: preview.totalInvestments,
        remainingAmount: preview.remainingAmount,
        savingsAllocation: input.savingsAllocation,
        investmentAllocation:
          input.investmentAllocation,
        carryOverAllocation:
          input.carryOverAllocation,
        transactionIds: transactions.map(
          item => item.id,
        ),
        status: 'closed',
        closedAt: now,
      };

      await db.monthClosings.add(closing);

      await db.budgets.update(budget.id, {
        status: 'closed',
        updatedAt: now,
      });

      return closing;
    },
  );
}

export async function reopenMonth(
  month: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.budgets,
      db.accounts,
      db.transactions,
      db.monthClosings,
    ],
    async () => {
      const budget = await requireBudget(month);

      if (budget.status !== 'closed') {
        throw new Error('Month is already open');
      }

      const closing = await getMonthClosing(month);

      if (!closing) {
        throw new Error(
          'Month closing record not found',
        );
      }

      const laterClosedBudgets = await db.budgets
        .filter(
          item =>
            item.month > month &&
            item.status === 'closed',
        )
        .count();

      if (laterClosedBudgets > 0) {
        throw new Error(
          'Reopen later closed months first',
        );
      }

      const transactions =
        await db.transactions.bulkGet(
          closing.transactionIds,
        );

      for (const transaction of transactions) {
        if (
          !transaction ||
          transaction.monthClosingId !== closing.id ||
          transaction.type !== 'transfer'
        ) {
          throw new Error(
            'Invalid month closing transaction',
          );
        }

        const source = await getAccount(
          transaction.accountId,
        );

        const destination = await getAccount(
          transaction.toAccountId!,
        );

        if (source.archived || destination.archived) {
          throw new Error(
            'Restore archived accounts first',
          );
        }

        const destinationBalance =
          await getAccountBalance(destination.id);

        if (
          destinationBalance < transaction.amount
        ) {
          throw new Error(
            'Insufficient balance to reverse transfer',
          );
        }

        const transactionBudget = await getBudget(
          transaction.date.slice(0, 7),
        );

        if (
          transactionBudget?.status === 'closed' &&
          transactionBudget.id !== budget.id
        ) {
          throw new Error(
            'Reopen the transfer month first',
          );
        }
      }

      const now = new Date().toISOString();

      if (closing.carryOverAllocation > 0) {
        const nextBudget = await getBudget(
          getNextMonth(month),
        );

        if (!nextBudget) {
          throw new Error(
            'Next month budget not found',
          );
        }

        if (
          nextBudget.status === 'closed' ||
          nextBudget.carryOver <
            closing.carryOverAllocation
        ) {
          throw new Error(
            'Cannot reverse carry-over',
          );
        }

        await db.budgets.update(nextBudget.id, {
          carryOver:
            nextBudget.carryOver -
            closing.carryOverAllocation,
          updatedAt: now,
        });
      }

      await db.transactions.bulkDelete(
        closing.transactionIds,
      );

      await db.monthClosings.update(closing.id, {
        status: 'reopened',
        reopenedAt: now,
      });

      await db.budgets.update(budget.id, {
        status: 'open',
        updatedAt: now,
      });
    },
  );
}

export async function getMonthClosingHistory(
  year?: number,
  includeReopened = false,
): Promise<MonthClosing[]> {
  const closings = await db.monthClosings.toArray();

  return closings
    .filter(
      item =>
        (
          year === undefined ||
          item.month.startsWith(`${year}-`)
        ) &&
        (
          includeReopened ||
          item.status === 'closed'
        ),
    )
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        b.closedAt.localeCompare(a.closedAt),
    );
}
