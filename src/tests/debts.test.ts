
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createDebt,
  getDebt,
  getDebtSummary,
  getDebts,
  increaseDebt,
  recordDebtPayment,
  getDebtMovements,
  getTotalPayableDebt,
  getTotalReceivableDebt,
  deleteDebt,
  deleteDebtMovement,
  updateDebt,
} from '../services/debts';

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
  getNetWorth,
  getNetWorthAmount,
} from '../services/networth';

import {
  updateInvestmentValue,
} from '../services/investments';

import { toCents } from '../utils/money';

async function prepareAccount(
  balance = 2800,
) {
  return createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: toCents(balance),
  });
}

describe('Debt management', () => {
  it('creates an existing payable debt', async () => {
    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(1000),
      remainingAmount: toCents(600),
      existingDebt: true,
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.totalBorrowed).toBe(100000);
    expect(summary.totalPaid).toBe(40000);
    expect(summary.remaining).toBe(60000);
    expect(summary.status).toBe('active');
  });

  it('creates an existing receivable debt', async () => {
    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      remainingAmount: toCents(300),
      existingDebt: true,
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(30000);
    expect(summary.totalPaid).toBe(20000);
  });

  it('does not change account balances for existing debts', async () => {
    const account = await prepareAccount();

    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(1000),
      existingDebt: true,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('increases account balance when borrowing money', async () => {
    const account = await prepareAccount();

    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(330000);
  });

  it('decreases account balance when lending money', async () => {
    const account = await prepareAccount();

    await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(230000);
  });

  it('does not classify borrowing as income', async () => {
    const account = await prepareAccount();

    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getTransactions({
        type: 'income',
      }),
    ).toHaveLength(0);

    expect(
      await getTransactions({
        type: 'debt_received',
      }),
    ).toHaveLength(1);
  });

  it('does not classify lending as an expense', async () => {
    const account = await prepareAccount();

    await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getTransactions({
        type: 'expense',
      }),
    ).toHaveLength(0);

    expect(
      await getTransactions({
        type: 'debt_given',
      }),
    ).toHaveLength(1);
  });

  it('rejects invalid remaining debt amounts', async () => {
    await expect(
      createDebt({
        direction: 'payable',
        personName: 'Elvin',
        originalAmount: toCents(500),
        remainingAmount: toCents(600),
        existingDebt: true,
      }),
    ).rejects.toThrow();
  });

  it('increases an existing debt', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await increaseDebt({
      debtId: debt.id,
      accountId: account.id,
      amount: toCents(200),
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(70000);
    expect(summary.totalBorrowed).toBe(70000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(300000);
  });

  it('increases money owed to the user', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(300),
      existingDebt: true,
    });

    await increaseDebt({
      debtId: debt.id,
      accountId: account.id,
      amount: toCents(100),
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(40000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(270000);
  });

  it('updates debt information', async () => {
    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await updateDebt(debt.id, {
      personName: 'Elvin Bank',
      interestRate: 5,
      dueDate: '2027-01-15',
    });

    const updated = await getDebt(debt.id);

    expect(updated.personName).toBe('Elvin Bank');
    expect(updated.interestRate).toBe(5);
    expect(updated.dueDate).toBe('2027-01-15');
  });

  it('calculates total payable and receivable debts', async () => {
    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(600),
      existingDebt: true,
    });

    await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(300),
      existingDebt: true,
    });

    await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(300),
      existingDebt: true,
    });

    expect(
      await getTotalPayableDebt(),
    ).toBe(90000);

    expect(
      await getTotalReceivableDebt(),
    ).toBe(30000);
  });
});

describe('Debt payments', () => {
  it('records a partial debt repayment', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(1000),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(80000);
    expect(summary.totalPaid).toBe(20000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(260000);
  });

  it('records collection of money owed', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(30000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(300000);
  });

  it('settles a fully repaid debt', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(500),
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(0);
    expect(summary.status).toBe('settled');

    expect(
      await getDebts('payable'),
    ).toHaveLength(0);

    expect(
      await getDebts('payable', true),
    ).toHaveLength(1);
  });

  it('rejects payments exceeding outstanding debt', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await expect(
      recordDebtPayment({
        debtId: debt.id,
        accountId: account.id,
        principalAmount: toCents(600),
      }),
    ).rejects.toThrow();

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('records interest separately from principal', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(1000),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
      interestAmount: toCents(20),
      interestCategoryId: 'necessities',
    });

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(80000);
    expect(summary.totalInterest).toBe(2000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(258000);

    const expenses = await getTransactions({
      type: 'expense',
    });

    expect(expenses).toHaveLength(1);
    expect(expenses[0].amount).toBe(2000);
  });

  it('records received interest as income', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(100),
      interestAmount: toCents(10),
      interestCategoryId: 'other-income',
    });

    const income = await getTransactions({
      type: 'income',
    });

    expect(income).toHaveLength(1);
    expect(income[0].amount).toBe(1000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(291000);
  });

  it('preserves debt payment history', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(1000),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(100),
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    expect(
      await getDebtMovements(debt.id),
    ).toHaveLength(2);

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(70000);
  });

  it('reverses a deleted debt payment', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    const movements = await getDebtMovements(
      debt.id,
    );

    await deleteDebtMovement(movements[0].id);

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(50000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('prevents deleting debts with payment history', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(100),
    });

    await expect(
      deleteDebt(debt.id),
    ).rejects.toThrow();
  });

  it('deletes an existing debt without financial history', async () => {
    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    await deleteDebt(debt.id);

    await expect(
      getDebt(debt.id),
    ).rejects.toThrow();
  });
});

describe('Net Worth', () => {
  it('calculates zero net worth without financial data', async () => {
    expect(
      await getNetWorthAmount(),
    ).toBe(0);
  });

  it('calculates total assets and liabilities', async () => {
    await prepareAccount(4000);

    await createAccount({
      name: 'Cash',
      type: 'cash',
      initialBalance: toCents(500),
    });

    await createAccount({
      name: 'Savings',
      type: 'savings',
      initialBalance: toCents(5000),
    });

    await createAccount({
      name: 'Investment',
      type: 'investment',
      initialBalance: toCents(5000),
    });

    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(900),
      existingDebt: true,
    });

    await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(300),
      existingDebt: true,
    });

    const summary = await getNetWorth();

    expect(summary.totalAccountAssets).toBe(1450000);
    expect(summary.totalReceivables).toBe(30000);
    expect(summary.totalLiabilities).toBe(90000);
    expect(summary.totalAssets).toBe(1480000);
    expect(summary.netWorth).toBe(1390000);
  });

  it('increases net worth after receiving income', async () => {
    const account = await prepareAccount(0);

    await createTransaction({
      type: 'income',
      amount: toCents(2800),
      accountId: account.id,
      categoryId: 'salary',
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(280000);
  });

  it('decreases net worth after an expense', async () => {
    const account = await prepareAccount();

    await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'necessities',
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(270000);
  });

  it('preserves net worth after account transfers', async () => {
    const account = await prepareAccount();

    const savings = await createAccount({
      name: 'Savings',
      type: 'savings',
      initialBalance: 0,
    });

    const before = await getNetWorthAmount();

    await transferBetweenAccounts({
      fromAccountId: account.id,
      toAccountId: savings.id,
      amount: toCents(420),
      categoryId: 'savings',
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('preserves net worth when borrowing money', async () => {
    const account = await prepareAccount();

    const before = await getNetWorthAmount();

    await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('preserves net worth when lending money', async () => {
    const account = await prepareAccount();

    const before = await getNetWorthAmount();

    await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: false,
      accountId: account.id,
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('preserves net worth when repaying principal', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Elvin',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    const before = await getNetWorthAmount();

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('preserves net worth when collecting principal', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    const before = await getNetWorthAmount();

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(200),
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('decreases net worth when paying interest', async () => {
    const account = await prepareAccount();

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    const before = await getNetWorthAmount();

    await recordDebtPayment({
      debtId: debt.id,
      accountId: account.id,
      principalAmount: toCents(100),
      interestAmount: toCents(20),
      interestCategoryId: 'necessities',
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before - 2000);
  });

  it('updates net worth after investment valuation', async () => {
    const investment = await createAccount({
      name: 'Investment',
      type: 'investment',
      initialBalance: toCents(5000),
    });

    await updateInvestmentValue({
      accountId: investment.id,
      marketValue: toCents(5500),
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(550000);
  });

  it('supports negative net worth', async () => {
    await prepareAccount(100);

    await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(500),
      existingDebt: true,
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(-40000);
  });
});
