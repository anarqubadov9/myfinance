
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createBackup,
  serializeBackup,
  parseBackup,
  validateBackup,
  restoreBackup,
  getBackupSummary,
  confirmBackupSaved,
  getLastBackupDate,
} from '../services/backup';

import {
  createAccount,
  getAccountBalance,
  getAccounts,
} from '../services/accounts';

import {
  createTransaction,
  getTransactions,
} from '../services/transactions';

import {
  createMonthlyBudget,
  getBudgetSummary,
} from '../services/budgets';

import {
  createCategory,
  getCategory,
} from '../services/categories';

import {
  createDebt,
  getDebtSummary,
  recordDebtPayment,
} from '../services/debts';

import {
  createSubscription,
  confirmSubscriptionPayment,
  getSubscriptionHistory,
} from '../services/subscriptions';

import {
  updateInvestmentValue,
  getInvestmentHistory,
} from '../services/investments';

import {
  getNetWorthAmount,
} from '../services/networth';

import {
  setLanguage,
  getLanguage,
} from '../services/settings';

import {
  SCHEMA_VERSION,
  APP_VERSION,
} from '../db/database';

import {
  currentMonth,
  today,
} from '../utils/dates';

async function prepareBackupData() {
  const month = currentMonth();

  await createMonthlyBudget(
    month,
    280000,
  );

  const account = await createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: 280000,
  });

  const category = await createCategory({
    name: 'Travel',
    type: 'expense',
    parentId: 'entertainment',
  });

  await createTransaction({
    type: 'expense',
    amount: 18000,
    accountId: account.id,
    categoryId: 'entertainment',
    subcategoryId: category.id,
  });

  const debt = await createDebt({
    direction: 'payable',
    personName: 'Elvin',
    originalAmount: 50000,
    existingDebt: true,
  });

  await recordDebtPayment({
    debtId: debt.id,
    accountId: account.id,
    principalAmount: 10000,
  });

  const subscription = await createSubscription({
    name: 'Netflix',
    amount: 1399,
    accountId: account.id,
    categoryId: 'entertainment',
    frequency: 'monthly',
    nextPaymentDate: today(),
  });

  await confirmSubscriptionPayment({
    subscriptionId: subscription.id,
    expectedPaymentDate:
      subscription.nextPaymentDate,
  });

  const investment = await createAccount({
    name: 'Investment',
    type: 'investment',
    initialBalance: 500000,
  });

  await updateInvestmentValue({
    accountId: investment.id,
    marketValue: 550000,
  });

  await setLanguage('en');

  return {
    month,
    account,
    category,
    debt,
    subscription,
    investment,
  };
}

describe('Backup creation', () => {
  it('creates a backup with version information', async () => {
    const backup = await createBackup();

    expect(backup.schemaVersion).toBe(
      SCHEMA_VERSION,
    );

    expect(backup.appVersion).toBe(
      APP_VERSION,
    );

    expect(backup.exportedAt).toBeDefined();
  });

  it('includes all database tables', async () => {
    const backup = await createBackup();

    const keys = [
      'accounts',
      'categories',
      'transactions',
      'budgets',
      'budgetAllocations',
      'debts',
      'debtMovements',
      'subscriptions',
      'scheduledPayments',
      'investmentValuations',
      'monthClosings',
      'settings',
    ];

    for (const key of keys) {
      expect(backup).toHaveProperty(key);
    }
  });

  it('serializes and parses backup data', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    const content = serializeBackup(backup);

    const parsed = parseBackup(content);

    expect(parsed).toEqual(backup);
  });

  it('creates an accurate backup summary', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    const summary = getBackupSummary(
      backup,
    );

    expect(summary.accounts).toBe(2);
    expect(summary.transactions).toBe(4);
    expect(summary.budgets).toBe(1);
    expect(summary.debts).toBe(1);
    expect(summary.subscriptions).toBe(1);
  });

  it('records the confirmed backup date', async () => {
    await confirmBackupSaved();

    expect(
      await getLastBackupDate(),
    ).toBeDefined();
  });
});

describe('Backup validation', () => {
  it('rejects invalid JSON', () => {
    expect(() =>
      parseBackup('invalid json'),
    ).toThrow();
  });

  it('rejects unsupported database versions', async () => {
    const backup = await createBackup();

    expect(() =>
      validateBackup({
        ...backup,
        schemaVersion: 999,
      }),
    ).toThrow();
  });

  it('rejects missing database tables', async () => {
    const backup = await createBackup();

    expect(() =>
      validateBackup({
        ...backup,
        accounts: undefined,
      }),
    ).toThrow();
  });

  it('rejects duplicate record identifiers', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    backup.accounts.push(
      backup.accounts[0],
    );

    expect(() =>
      validateBackup(backup),
    ).toThrow();
  });

  it('rejects missing account references', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    backup.transactions[0].accountId =
      'nonexistent-account';

    expect(() =>
      validateBackup(backup),
    ).toThrow();
  });

  it('rejects invalid monetary values', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    backup.accounts[0].initialBalance = 1.5;

    expect(() =>
      validateBackup(backup),
    ).toThrow();
  });

  it('rejects unsupported application settings', async () => {
    const backup = await createBackup();

    expect(() =>
      validateBackup({
        ...backup,
        settings: [
          {
            ...backup.settings[0],
            currency: 'USD',
          },
        ],
      }),
    ).toThrow();
  });
});

describe('Backup restoration', () => {
  it('requires explicit restoration confirmation', async () => {
    const backup = await createBackup();

    await expect(
      restoreBackup(backup, false),
    ).rejects.toThrow();
  });

  it('restores account balances and financial history', async () => {
    const data = await prepareBackupData();

    const before = await getAccountBalance(
      data.account.id,
    );

    const backup = await createBackup();

    await createTransaction({
      type: 'expense',
      amount: 5000,
      accountId: data.account.id,
      categoryId: 'necessities',
    });

    await restoreBackup(
      backup,
      true,
    );

    expect(
      await getAccountBalance(data.account.id),
    ).toBe(before);

    expect(
      await getTransactions(),
    ).toHaveLength(4);
  });

  it('restores all financial modules', async () => {
    const data = await prepareBackupData();

    const before = await getNetWorthAmount();

    const backup = await createBackup();

    await restoreBackup(
      backup,
      true,
    );

    expect(
      await getNetWorthAmount(),
    ).toBe(before);

    expect(
      (await getCategory(data.category.id)).name,
    ).toBe('Travel');

    expect(
      (await getDebtSummary(data.debt.id))
        .remaining,
    ).toBe(40000);

    expect(
      await getSubscriptionHistory(
        data.subscription.id,
      ),
    ).toHaveLength(1);

    expect(
      await getInvestmentHistory(
        data.investment.id,
      ),
    ).toHaveLength(1);

    expect(
      (await getBudgetSummary(data.month))
        .totalExpenses,
    ).toBe(19399);

    expect(
      await getLanguage(),
    ).toBe('en');
  });

  it('replaces data instead of duplicating records', async () => {
    await prepareBackupData();

    const backup = await createBackup();

    await restoreBackup(backup, true);
    await restoreBackup(backup, true);

    expect(
      await getAccounts(),
    ).toHaveLength(2);

    expect(
      await getTransactions(),
    ).toHaveLength(4);
  });

  it('preserves existing data after invalid restoration', async () => {
    const data = await prepareBackupData();

    const before = await getAccountBalance(
      data.account.id,
    );

    const backup = await createBackup();

    backup.transactions[0].accountId =
      'invalid-account';

    await expect(
      restoreBackup(backup, true),
    ).rejects.toThrow();

    expect(
      await getAccountBalance(data.account.id),
    ).toBe(before);
  });

  it('rolls back restoration when a unique index fails', async () => {
    const data = await prepareBackupData();

    const before = await getNetWorthAmount();

    const backup = await createBackup();

    backup.budgets.push({
      ...backup.budgets[0],
      id: crypto.randomUUID(),
    });

    await expect(
      restoreBackup(backup, true),
    ).rejects.toThrow();

    expect(
      await getNetWorthAmount(),
    ).toBe(before);

    expect(
      await getAccounts(),
    ).toHaveLength(2);

    expect(
      (await getBudgetSummary(data.month))
        .expectedIncome,
    ).toBe(280000);
  });
});
