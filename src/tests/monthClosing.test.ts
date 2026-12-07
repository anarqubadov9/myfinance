
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createMonthlyBudget,
  getBudget,
  getBudgetSummary,
  updateExpectedIncome,
} from '../services/budgets';

import {
  createAccount,
  getAccountBalance,
  transferBetweenAccounts,
} from '../services/accounts';

import {
  createTransaction,
  getTransactions,
} from '../services/transactions';

import {
  getMonthClosingPreview,
  closeMonth,
  reopenMonth,
  getMonthClosing,
  getMonthClosingHistory,
} from '../services/monthClosing';

import {
  getNetWorthAmount,
} from '../services/networth';

import {
  currentMonth,
  getPreviousMonth,
  getMonthStart,
  getNextMonth,
} from '../utils/dates';

async function prepareClosing() {
  const month = getPreviousMonth(
    currentMonth(),
  );

  const date = getMonthStart(month);

  await createMonthlyBudget(
    month,
    280000,
  );

  const bank = await createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: 0,
  });

  const savings = await createAccount({
    name: 'Savings',
    type: 'savings',
    initialBalance: 0,
  });

  const investment = await createAccount({
    name: 'Investment',
    type: 'investment',
    initialBalance: 0,
  });

  await createTransaction({
    type: 'income',
    amount: 280000,
    accountId: bank.id,
    categoryId: 'salary',
    date,
  });

  await createTransaction({
    type: 'expense',
    amount: 134200,
    accountId: bank.id,
    categoryId: 'necessities',
    date,
  });

  await createTransaction({
    type: 'expense',
    amount: 38800,
    accountId: bank.id,
    categoryId: 'entertainment',
    date,
  });

  await transferBetweenAccounts({
    fromAccountId: bank.id,
    toAccountId: savings.id,
    amount: 42000,
    categoryId: 'savings',
    date,
  });

  await transferBetweenAccounts({
    fromAccountId: bank.id,
    toAccountId: investment.id,
    amount: 42000,
    categoryId: 'investment',
    date,
  });

  return {
    month,
    date,
    bank,
    savings,
    investment,
  };
}

describe('Month closing calculations', () => {
  it('calculates the remaining monthly amount', async () => {
    const { month } = await prepareClosing();

    const preview = await getMonthClosingPreview(
      month,
    );

    expect(preview.actualIncome).toBe(280000);
    expect(preview.totalExpenses).toBe(173000);
    expect(preview.totalSavings).toBe(42000);
    expect(preview.totalInvestments).toBe(42000);
    expect(preview.remainingAmount).toBe(23000);
    expect(preview.distributableAmount).toBe(23000);
    expect(preview.deficit).toBe(0);
  });

  it('uses actual income instead of expected income', async () => {
    const { month } = await prepareClosing();

    await updateExpectedIncome(
      month,
      300000,
    );

    const preview = await getMonthClosingPreview(
      month,
    );

    expect(preview.expectedIncome).toBe(300000);
    expect(preview.actualIncome).toBe(280000);
    expect(preview.remainingAmount).toBe(23000);
  });

  it('detects a monthly deficit', async () => {
    const { month, bank, date } =
      await prepareClosing();

    await createTransaction({
      type: 'expense',
      amount: 30000,
      accountId: bank.id,
      categoryId: 'necessities',
      date,
    });

    const preview = await getMonthClosingPreview(
      month,
    );

    expect(preview.remainingAmount).toBe(-7000);
    expect(preview.deficit).toBe(7000);
    expect(preview.distributableAmount).toBe(0);
  });
});

describe('Closing monthly budgets', () => {
  it('allocates the remaining amount to savings', async () => {
    const { month, bank, savings } =
      await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 23000,
      investmentAllocation: 0,
      carryOverAllocation: 0,
      sourceAccountId: bank.id,
      savingsAccountId: savings.id,
    });

    expect(
      await getAccountBalance(bank.id),
    ).toBe(0);

    expect(
      await getAccountBalance(savings.id),
    ).toBe(65000);

    expect(
      (await getBudget(month))?.status,
    ).toBe('closed');
  });

  it('allocates the remaining amount to investments', async () => {
    const { month, bank, investment } =
      await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 23000,
      carryOverAllocation: 0,
      sourceAccountId: bank.id,
      investmentAccountId: investment.id,
    });

    expect(
      await getAccountBalance(investment.id),
    ).toBe(65000);

    expect(
      await getAccountBalance(bank.id),
    ).toBe(0);
  });

  it('splits the remaining amount', async () => {
    const {
      month,
      bank,
      savings,
      investment,
    } = await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 10000,
      investmentAllocation: 10000,
      carryOverAllocation: 3000,
      sourceAccountId: bank.id,
      savingsAccountId: savings.id,
      investmentAccountId: investment.id,
    });

    expect(
      await getAccountBalance(bank.id),
    ).toBe(3000);

    expect(
      await getAccountBalance(savings.id),
    ).toBe(52000);

    expect(
      await getAccountBalance(investment.id),
    ).toBe(52000);

    const nextBudget = await getBudget(
      getNextMonth(month),
    );

    expect(nextBudget?.carryOver).toBe(3000);
  });

  it('carries the remaining amount into the next month', async () => {
    const { month, bank } =
      await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    });

    const nextBudget = await getBudget(
      getNextMonth(month),
    );

    expect(nextBudget?.carryOver).toBe(23000);

    expect(
      await getAccountBalance(bank.id),
    ).toBe(23000);
  });

  it('does not classify carry-over as new income', async () => {
    const { month } = await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    });

    const summary = await getBudgetSummary(
      getNextMonth(month),
    );

    expect(summary.actualIncome).toBe(0);
    expect(summary.carryOver).toBe(23000);
    expect(summary.availableBudget).toBe(23000);
  });

  it('rejects incomplete allocation', async () => {
    const { month } = await prepareClosing();

    await expect(
      closeMonth({
        month,
        savingsAllocation: 0,
        investmentAllocation: 0,
        carryOverAllocation: 10000,
      }),
    ).rejects.toThrow();
  });

  it('rejects excessive allocation', async () => {
    const { month } = await prepareClosing();

    await expect(
      closeMonth({
        month,
        savingsAllocation: 0,
        investmentAllocation: 0,
        carryOverAllocation: 30000,
      }),
    ).rejects.toThrow();
  });

  it('rejects negative allocation amounts', async () => {
    const { month } = await prepareClosing();

    await expect(
      closeMonth({
        month,
        savingsAllocation: -1000,
        investmentAllocation: 0,
        carryOverAllocation: 24000,
      }),
    ).rejects.toThrow();
  });

  it('prevents duplicate month closing', async () => {
    const { month } = await prepareClosing();

    const input = {
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    };

    await closeMonth(input);

    await expect(
      closeMonth(input),
    ).rejects.toThrow();

    expect(
      (await getBudget(getNextMonth(month)))
        ?.carryOver,
    ).toBe(23000);
  });

  it('allows closing a month with a deficit', async () => {
    const { month, bank, date } =
      await prepareClosing();

    await createTransaction({
      type: 'expense',
      amount: 30000,
      accountId: bank.id,
      categoryId: 'necessities',
      date,
    });

    const closing = await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 0,
    });

    expect(closing.remainingAmount).toBe(-7000);
    expect(closing.status).toBe('closed');
  });

  it('rejects closing transfers without sufficient balance', async () => {
    const { month, savings } =
      await prepareClosing();

    const empty = await createAccount({
      name: 'Empty bank account',
      type: 'bank',
      initialBalance: 0,
    });

    await expect(
      closeMonth({
        month,
        savingsAllocation: 23000,
        investmentAllocation: 0,
        carryOverAllocation: 0,
        sourceAccountId: empty.id,
        savingsAccountId: savings.id,
      }),
    ).rejects.toThrow();

    expect(
      (await getBudget(month))?.status,
    ).toBe('open');
  });

  it('preserves net worth during closing transfers', async () => {
    const { month, bank, savings } =
      await prepareClosing();

    const before = await getNetWorthAmount();

    await closeMonth({
      month,
      savingsAllocation: 23000,
      investmentAllocation: 0,
      carryOverAllocation: 0,
      sourceAccountId: bank.id,
      savingsAccountId: savings.id,
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('prevents transactions in closed months', async () => {
    const { month, bank, date } =
      await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    });

    await expect(
      createTransaction({
        type: 'expense',
        amount: 1000,
        accountId: bank.id,
        categoryId: 'necessities',
        date,
      }),
    ).rejects.toThrow();
  });
});

describe('Reopening monthly budgets', () => {
  it('reopens a closed month', async () => {
    const { month } = await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    });

    await reopenMonth(month);

    expect(
      (await getBudget(month))?.status,
    ).toBe('open');

    expect(
      await getMonthClosing(month),
    ).toBeUndefined();
  });

  it('reverses carry-over when reopening', async () => {
    const { month } = await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    });

    await reopenMonth(month);

    expect(
      (await getBudget(getNextMonth(month)))
        ?.carryOver,
    ).toBe(0);
  });

  it('reverses closing transfers', async () => {
    const { month, bank, savings } =
      await prepareClosing();

    await closeMonth({
      month,
      savingsAllocation: 23000,
      investmentAllocation: 0,
      carryOverAllocation: 0,
      sourceAccountId: bank.id,
      savingsAccountId: savings.id,
    });

    await reopenMonth(month);

    expect(
      await getAccountBalance(bank.id),
    ).toBe(23000);

    expect(
      await getAccountBalance(savings.id),
    ).toBe(42000);
  });

  it('prevents duplicate transfers after reopening and reclosing', async () => {
    const { month, bank, savings } =
      await prepareClosing();

    const input = {
      month,
      savingsAllocation: 23000,
      investmentAllocation: 0,
      carryOverAllocation: 0,
      sourceAccountId: bank.id,
      savingsAccountId: savings.id,
    };

    await closeMonth(input);
    await reopenMonth(month);
    await closeMonth(input);

    expect(
      await getAccountBalance(savings.id),
    ).toBe(65000);

    const transactions = await getTransactions({
      type: 'transfer',
    });

    expect(
      transactions.filter(
        item => item.monthClosingId,
      ),
    ).toHaveLength(1);
  });

  it('preserves closing history', async () => {
    const { month } = await prepareClosing();

    const input = {
      month,
      savingsAllocation: 0,
      investmentAllocation: 0,
      carryOverAllocation: 23000,
    };

    await closeMonth(input);
    await reopenMonth(month);
    await closeMonth(input);

    expect(
      await getMonthClosingHistory(),
    ).toHaveLength(1);

    expect(
      await getMonthClosingHistory(
        undefined,
        true,
      ),
    ).toHaveLength(2);
  });
});
