
import { db } from '../db/database';

import type {
  Debt,
  DebtDirection,
  DebtMovement,
  Money,
  Recurrence,
  Transaction,
} from '../db/types';

import {
  isValidMoney,
  isPositiveMoney,
  sumMoney,
} from '../utils/money';

import {
  today,
  parseDate,
} from '../utils/dates';

import { getAccount } from './accounts';
import { ensureMonthIsOpen } from './transactions';

export interface CreateDebtInput {
  direction: DebtDirection;
  personName: string;
  originalAmount: Money;
  existingDebt: boolean;
  remainingAmount?: Money;
  accountId?: string;
  interestRate?: number;
  dueDate?: string;
  installmentAmount?: Money;
  installmentFrequency?: Recurrence;
  date?: string;
  note?: string;
}

export interface DebtSummary extends Debt {
  totalBorrowed: Money;
  totalPaid: Money;
  totalInterest: Money;
  remaining: Money;
}

export interface DebtPaymentInput {
  debtId: string;
  accountId: string;
  principalAmount: Money;
  interestAmount?: Money;
  interestCategoryId?: string;
  date?: string;
  note?: string;
}

export interface IncreaseDebtInput {
  debtId: string;
  accountId: string;
  amount: Money;
  date?: string;
  note?: string;
}

function validateDebtTerms(
  interestRate?: number,
  dueDate?: string,
  installmentAmount?: Money,
  installmentFrequency?: Recurrence,
): void {
  if (
    interestRate !== undefined &&
    (
      !Number.isFinite(interestRate) ||
      interestRate < 0
    )
  ) {
    throw new Error('Invalid interest rate');
  }

  if (dueDate) {
    parseDate(dueDate);
  }

  if (
    installmentAmount !== undefined &&
    !isPositiveMoney(installmentAmount)
  ) {
    throw new Error('Invalid installment amount');
  }

  if (
    (installmentAmount !== undefined) !==
    (installmentFrequency !== undefined)
  ) {
    throw new Error('Incomplete installment plan');
  }
}

async function validateDebtAccount(
  accountId: string,
): Promise<void> {
  const account = await getAccount(accountId);

  if (account.archived) {
    throw new Error('Account is archived');
  }
}

async function validateMovementDate(
  date: string,
): Promise<void> {
  parseDate(date);

  if (date > today()) {
    throw new Error('Future transaction is not allowed');
  }

  await ensureMonthIsOpen(date);
}

export async function getDebt(
  debtId: string,
): Promise<Debt> {
  const debt = await db.debts.get(debtId);

  if (!debt) {
    throw new Error('Debt not found');
  }

  return debt;
}

export async function getDebtMovements(
  debtId: string,
): Promise<DebtMovement[]> {
  const movements = await db.debtMovements
    .where('debtId')
    .equals(debtId)
    .toArray();

  return movements.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export async function getDebtSummary(
  debtId: string,
): Promise<DebtSummary> {
  return db.transaction(
    'r',
    db.debts,
    db.debtMovements,
    async () => {
      const debt = await getDebt(debtId);

      const movements =
        await getDebtMovements(debtId);

      const increases = sumMoney(
        movements
          .filter(item => item.type === 'increase')
          .map(item => item.principalAmount),
      );

      const payments = sumMoney(
        movements
          .filter(item => item.type === 'payment')
          .map(item => item.principalAmount),
      );

      const totalInterest = sumMoney(
        movements
          .filter(item => item.type === 'payment')
          .map(item => item.interestAmount),
      );

      const totalBorrowed = sumMoney([
        debt.originalAmount,
        increases,
      ]);

      const previousPayments =
        debt.originalAmount -
        debt.openingOutstanding;

      const totalPaid = sumMoney([
        previousPayments,
        payments,
      ]);

      const remaining = sumMoney([
        debt.openingOutstanding,
        increases,
        -payments,
      ]);

      return {
        ...debt,
        totalBorrowed,
        totalPaid,
        totalInterest,
        remaining,
      };
    },
  );
}

export async function createDebt(
  input: CreateDebtInput,
): Promise<Debt> {
  const personName = input.personName.trim();

  if (!personName) {
    throw new Error('Person name is required');
  }

  if (!isPositiveMoney(input.originalAmount)) {
    throw new Error('Invalid debt amount');
  }

  const remaining = input.existingDebt
    ? input.remainingAmount ?? input.originalAmount
    : input.originalAmount;

  if (
    !isValidMoney(remaining) ||
    remaining < 0 ||
    remaining > input.originalAmount
  ) {
    throw new Error('Invalid remaining amount');
  }

  validateDebtTerms(
    input.interestRate,
    input.dueDate,
    input.installmentAmount,
    input.installmentFrequency,
  );

  const date = input.date ?? today();

  parseDate(date);

  if (date > today()) {
    throw new Error('Invalid debt date');
  }

  return db.transaction(
    'rw',
    [
      db.debts,
      db.accounts,
      db.transactions,
      db.budgets,
    ],
    async () => {
      if (!input.existingDebt) {
        if (!input.accountId) {
          throw new Error('Account is required');
        }

        await validateMovementDate(date);
        await validateDebtAccount(input.accountId);
      }

      const now = new Date().toISOString();

      const debt: Debt = {
        id: crypto.randomUUID(),
        direction: input.direction,
        personName,
        originalAmount: input.originalAmount,
        openingOutstanding: remaining,
        interestRate: input.interestRate,
        dueDate: input.dueDate,
        installmentAmount: input.installmentAmount,
        installmentFrequency:
          input.installmentFrequency,
        status: remaining === 0
          ? 'settled'
          : 'active',
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await db.debts.add(debt);

      if (!input.existingDebt && input.accountId) {
        const transaction: Transaction = {
          id: crypto.randomUUID(),
          type: debt.direction === 'payable'
            ? 'debt_received'
            : 'debt_given',
          amount: input.originalAmount,
          accountId: input.accountId,
          debtId: debt.id,
          date,
          note: input.note?.trim(),
          createdAt: now,
          updatedAt: now,
        };

        await db.transactions.add(transaction);
      }

      return debt;
    },
  );
}

export async function getDebts(
  direction?: DebtDirection,
  includeSettled = false,
): Promise<DebtSummary[]> {
  return db.transaction(
    'r',
    db.debts,
    db.debtMovements,
    async () => {
      const debts = await db.debts.toArray();

      const filtered = debts.filter(
        item =>
          (!direction ||
            item.direction === direction) &&
          (includeSettled ||
            item.status === 'active'),
      );

      const summaries = await Promise.all(
        filtered.map(item =>
          getDebtSummary(item.id),
        ),
      );

      return summaries.sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt),
      );
    },
  );
}

export async function increaseDebt(
  input: IncreaseDebtInput,
): Promise<DebtMovement> {
  if (!isPositiveMoney(input.amount)) {
    throw new Error('Invalid debt increase');
  }

  const date = input.date ?? today();

  return db.transaction(
    'rw',
    [
      db.debts,
      db.debtMovements,
      db.accounts,
      db.transactions,
      db.budgets,
    ],
    async () => {
      const debt = await getDebt(input.debtId);

      await validateMovementDate(date);
      await validateDebtAccount(input.accountId);

      const summary = await getDebtSummary(debt.id);

      sumMoney([summary.remaining, input.amount]);
      sumMoney([summary.totalBorrowed, input.amount]);

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: debt.direction === 'payable'
          ? 'debt_received'
          : 'debt_given',
        amount: input.amount,
        accountId: input.accountId,
        debtId: debt.id,
        date,
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      const movement: DebtMovement = {
        id: crypto.randomUUID(),
        debtId: debt.id,
        type: 'increase',
        principalAmount: input.amount,
        interestAmount: 0,
        accountId: input.accountId,
        transactionIds: [transaction.id],
        date,
        note: input.note?.trim(),
        createdAt: now,
      };

      await db.transactions.add(transaction);
      await db.debtMovements.add(movement);

      await db.debts.update(debt.id, {
        status: 'active',
        updatedAt: now,
      });

      return movement;
    },
  );
}

export async function recordDebtPayment(
  input: DebtPaymentInput,
): Promise<DebtMovement> {
  const interest = input.interestAmount ?? 0;

  if (
    !isValidMoney(input.principalAmount) ||
    input.principalAmount < 0 ||
    !isValidMoney(interest) ||
    interest < 0
  ) {
    throw new Error('Invalid payment amount');
  }

  const totalPayment = sumMoney([
    input.principalAmount,
    interest,
  ]);

  if (totalPayment <= 0) {
    throw new Error('Payment must be positive');
  }

  const date = input.date ?? today();

  return db.transaction(
    'rw',
    [
      db.debts,
      db.debtMovements,
      db.accounts,
      db.transactions,
      db.categories,
      db.budgets,
    ],
    async () => {
      const debt = await getDebt(input.debtId);

      const summary = await getDebtSummary(debt.id);

      if (debt.status === 'settled') {
        throw new Error('Debt is already settled');
      }

      if (input.principalAmount > summary.remaining) {
        throw new Error(
          'Payment exceeds remaining debt',
        );
      }

      await validateMovementDate(date);
      await validateDebtAccount(input.accountId);

      const now = new Date().toISOString();

      const transactions: Transaction[] = [];

      if (input.principalAmount > 0) {
        transactions.push({
          id: crypto.randomUUID(),
          type: debt.direction === 'payable'
            ? 'debt_repayment'
            : 'debt_collection',
          amount: input.principalAmount,
          accountId: input.accountId,
          debtId: debt.id,
          date,
          note: input.note?.trim(),
          createdAt: now,
          updatedAt: now,
        });
      }

      if (interest > 0) {
        if (!input.interestCategoryId) {
          throw new Error(
            'Interest category is required',
          );
        }

        const category = await db.categories.get(
          input.interestCategoryId,
        );

        const interestType =
          debt.direction === 'payable'
            ? 'expense'
            : 'income';

        if (
          !category ||
          category.archived ||
          category.parentId ||
          category.type !== interestType
        ) {
          throw new Error('Invalid interest category');
        }

        transactions.push({
          id: crypto.randomUUID(),
          type: interestType,
          amount: interest,
          accountId: input.accountId,
          categoryId: category.id,
          debtId: debt.id,
          date,
          note: input.note?.trim(),
          createdAt: now,
          updatedAt: now,
        });
      }

      const movement: DebtMovement = {
        id: crypto.randomUUID(),
        debtId: debt.id,
        type: 'payment',
        principalAmount: input.principalAmount,
        interestAmount: interest,
        accountId: input.accountId,
        transactionIds: transactions.map(
          item => item.id,
        ),
        date,
        note: input.note?.trim(),
        createdAt: now,
      };

      await db.transactions.bulkAdd(transactions);
      await db.debtMovements.add(movement);

      const remaining =
        summary.remaining - input.principalAmount;

      await db.debts.update(debt.id, {
        status: remaining === 0
          ? 'settled'
          : 'active',
        updatedAt: now,
      });

      return movement;
    },
  );
}

export async function updateDebt(
  debtId: string,
  changes: Partial<
    Pick<
      Debt,
      | 'personName'
      | 'interestRate'
      | 'dueDate'
      | 'installmentAmount'
      | 'installmentFrequency'
      | 'note'
    >
  >,
): Promise<void> {
  await db.transaction(
    'rw',
    db.debts,
    async () => {
      const debt = await getDebt(debtId);

      const updated: Debt = {
        ...debt,
        ...changes,
        updatedAt: new Date().toISOString(),
      };

      updated.personName =
        updated.personName.trim();

      if (!updated.personName) {
        throw new Error('Person name is required');
      }

      validateDebtTerms(
        updated.interestRate,
        updated.dueDate,
        updated.installmentAmount,
        updated.installmentFrequency,
      );

      await db.debts.put(updated);
    },
  );
}

export async function deleteDebtMovement(
  movementId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.debts,
      db.debtMovements,
      db.transactions,
      db.budgets,
      db.scheduledPayments,
    ],
    async () => {
      const movement =
        await db.debtMovements.get(movementId);

      if (!movement) {
        throw new Error('Debt movement not found');
      }

      await ensureMonthIsOpen(movement.date);

      const transactions =
        await db.transactions.bulkGet(
          movement.transactionIds,
        );

      if (
        transactions.some(
          item => !item || item.scheduledPaymentId,
        )
      ) {
        throw new Error(
          'Payment must be corrected in its original module',
        );
      }

      const summary = await getDebtSummary(
        movement.debtId,
      );

      const remaining = movement.type === 'increase'
        ? summary.remaining - movement.principalAmount
        : sumMoney([
            summary.remaining,
            movement.principalAmount,
          ]);

      if (remaining < 0) {
        throw new Error(
          'Cannot remove this debt increase',
        );
      }

      await db.transactions.bulkDelete(
        movement.transactionIds,
      );

      await db.debtMovements.delete(movementId);

      await db.debts.update(movement.debtId, {
        status: remaining === 0
          ? 'settled'
          : 'active',
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function getTotalPayableDebt():
  Promise<Money> {
  const debts = await getDebts('payable');

  return sumMoney(
    debts.map(item => item.remaining),
  );
}

export async function getTotalReceivableDebt():
  Promise<Money> {
  const debts = await getDebts('receivable');

  return sumMoney(
    debts.map(item => item.remaining),
  );
}

export async function deleteDebt(
  debtId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.debts,
      db.debtMovements,
      db.transactions,
      db.scheduledPayments,
    ],
    async () => {
      await getDebt(debtId);

      const movements = await db.debtMovements
        .where('debtId')
        .equals(debtId)
        .count();

      const transactions = await db.transactions
        .where('debtId')
        .equals(debtId)
        .count();

      const scheduledPayments =
        await db.scheduledPayments
          .where('sourceId')
          .equals(debtId)
          .filter(item => item.sourceType === 'debt')
          .count();

      if (
        movements > 0 ||
        transactions > 0 ||
        scheduledPayments > 0
      ) {
        throw new Error(
          'Debt has financial history and cannot be deleted',
        );
      }

      await db.debts.delete(debtId);
    },
  );
}
