
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createAccount,
  getAccount,
  getAccountBalance,
  getTotalAssets,
  updateAccount,
  adjustAccountBalance,
  transferBetweenAccounts,
  archiveAccount,
  restoreAccount,
  deleteAccount,
} from '../services/accounts';

import {
  createTransaction,
  getTransactions,
  updateTransaction,
  deleteTransaction,
} from '../services/transactions';

import { toCents } from '../utils/money';
import { today } from '../utils/dates';

async function createBankAccount(
  balance = 2800,
) {
  return createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: toCents(balance),
  });
}

describe('Account management', () => {
  it('creates an account with an initial balance', async () => {
    const account = await createBankAccount();

    expect(account.name).toBe('Sparkasse');

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('renames an account', async () => {
    const account = await createBankAccount();

    await updateAccount(account.id, {
      name: 'ABB',
    });

    const updated = await getAccount(
      account.id,
    );

    expect(updated.name).toBe('ABB');
  });

  it('rejects empty account names', async () => {
    await expect(
      createAccount({
        name: '',
        type: 'bank',
        initialBalance: 0,
      }),
    ).rejects.toThrow();
  });

  it('calculates total account assets', async () => {
    await createBankAccount();

    await createAccount({
      name: 'Cash',
      type: 'cash',
      initialBalance: toCents(350),
    });

    await createAccount({
      name: 'Savings',
      type: 'savings',
      initialBalance: toCents(5000),
    });

    expect(
      await getTotalAssets(),
    ).toBe(815000);
  });

  it('adjusts an account balance', async () => {
    const account = await createBankAccount();

    await adjustAccountBalance(
      account.id,
      toCents(2750),
      'Balance correction',
    );

    expect(
      await getAccountBalance(account.id),
    ).toBe(275000);

    const transactions = await getTransactions({
      accountId: account.id,
      type: 'adjustment',
    });

    expect(transactions).toHaveLength(1);
    expect(transactions[0].amount).toBe(-5000);
  });

  it('archives an empty account', async () => {
    const account = await createBankAccount(0);

    await archiveAccount(account.id);

    expect(
      (await getAccount(account.id)).archived,
    ).toBe(true);
  });

  it('restores an archived account', async () => {
    const account = await createBankAccount(0);

    await archiveAccount(account.id);
    await restoreAccount(account.id);

    expect(
      (await getAccount(account.id)).archived,
    ).toBe(false);
  });

  it('prevents archiving a nonempty account', async () => {
    const account = await createBankAccount();

    await expect(
      archiveAccount(account.id),
    ).rejects.toThrow();
  });

  it('deletes an unused empty account', async () => {
    const account = await createBankAccount(0);

    await deleteAccount(account.id);

    await expect(
      getAccount(account.id),
    ).rejects.toThrow();
  });
});

describe('Income and expenses', () => {
  it('increases balance after receiving income', async () => {
    const account = await createBankAccount(0);

    await createTransaction({
      type: 'income',
      amount: toCents(2800),
      accountId: account.id,
      categoryId: 'salary',
      date: today(),
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('decreases balance after an expense', async () => {
    const account = await createBankAccount();

    await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'necessities',
      date: today(),
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(270000);
  });

  it('handles multiple financial transactions', async () => {
    const account = await createBankAccount(0);

    await createTransaction({
      type: 'income',
      amount: toCents(2800),
      accountId: account.id,
      categoryId: 'salary',
    });

    await createTransaction({
      type: 'expense',
      amount: toCents(1200),
      accountId: account.id,
      categoryId: 'necessities',
    });

    await createTransaction({
      type: 'expense',
      amount: toCents(180),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(142000);
  });

  it('updates an expense correctly', async () => {
    const account = await createBankAccount();

    const transaction = await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'necessities',
    });

    await updateTransaction(transaction.id, {
      amount: toCents(150),
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(265000);
  });

  it('restores balance after deleting an expense', async () => {
    const account = await createBankAccount();

    const transaction = await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'necessities',
    });

    await deleteTransaction(transaction.id);

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);
  });

  it('rejects negative expense amounts', async () => {
    const account = await createBankAccount();

    await expect(
      createTransaction({
        type: 'expense',
        amount: -10000,
        accountId: account.id,
        categoryId: 'necessities',
      }),
    ).rejects.toThrow();
  });

  it('rejects zero-value transactions', async () => {
    const account = await createBankAccount();

    await expect(
      createTransaction({
        type: 'expense',
        amount: 0,
        accountId: account.id,
        categoryId: 'necessities',
      }),
    ).rejects.toThrow();
  });

  it('rejects incorrect category types', async () => {
    const account = await createBankAccount();

    await expect(
      createTransaction({
        type: 'expense',
        amount: 10000,
        accountId: account.id,
        categoryId: 'salary',
      }),
    ).rejects.toThrow();
  });

  it('rejects transactions on archived accounts', async () => {
    const account = await createBankAccount(0);

    await archiveAccount(account.id);

    await expect(
      createTransaction({
        type: 'income',
        amount: 10000,
        accountId: account.id,
        categoryId: 'salary',
      }),
    ).rejects.toThrow();
  });

  it('filters income and expense transactions', async () => {
    const account = await createBankAccount();

    await createTransaction({
      type: 'income',
      amount: 10000,
      accountId: account.id,
      categoryId: 'salary',
    });

    await createTransaction({
      type: 'expense',
      amount: 5000,
      accountId: account.id,
      categoryId: 'entertainment',
    });

    expect(
      await getTransactions({
        type: 'income',
      }),
    ).toHaveLength(1);

    expect(
      await getTransactions({
        type: 'expense',
      }),
    ).toHaveLength(1);
  });

  it('allows a negative account balance', async () => {
    const account = await createBankAccount(50);

    await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'necessities',
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(-5000);
  });
});

describe('Account transfers', () => {
  it('updates both account balances', async () => {
    const bank = await createBankAccount();

    const cash = await createAccount({
      name: 'Cash',
      type: 'cash',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: cash.id,
      amount: toCents(200),
    });

    expect(
      await getAccountBalance(bank.id),
    ).toBe(260000);

    expect(
      await getAccountBalance(cash.id),
    ).toBe(20000);
  });

  it('does not change total assets', async () => {
    const bank = await createBankAccount();

    const savings = await createAccount({
      name: 'Savings',
      type: 'savings',
      initialBalance: 0,
    });

    const before = await getTotalAssets();

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: savings.id,
      amount: toCents(420),
      categoryId: 'savings',
    });

    expect(
      await getTotalAssets(),
    ).toBe(before);
  });

  it('does not count transfers as income or expenses', async () => {
    const bank = await createBankAccount();

    const investment = await createAccount({
      name: 'Investment',
      type: 'investment',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: investment.id,
      amount: toCents(420),
      categoryId: 'investment',
    });

    expect(
      await getTransactions({
        type: 'income',
      }),
    ).toHaveLength(0);

    expect(
      await getTransactions({
        type: 'expense',
      }),
    ).toHaveLength(0);

    expect(
      await getTransactions({
        type: 'transfer',
      }),
    ).toHaveLength(1);
  });

  it('rejects transfers to the same account', async () => {
    const account = await createBankAccount();

    await expect(
      transferBetweenAccounts({
        fromAccountId: account.id,
        toAccountId: account.id,
        amount: 10000,
      }),
    ).rejects.toThrow();
  });

  it('rejects negative transfer amounts', async () => {
    const bank = await createBankAccount();

    const cash = await createAccount({
      name: 'Cash',
      type: 'cash',
      initialBalance: 0,
    });

    await expect(
      transferBetweenAccounts({
        fromAccountId: bank.id,
        toAccountId: cash.id,
        amount: -10000,
      }),
    ).rejects.toThrow();
  });

  it('reverses balances after deleting a transfer', async () => {
    const bank = await createBankAccount();

    const cash = await createAccount({
      name: 'Cash',
      type: 'cash',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: cash.id,
      amount: toCents(200),
    });

    const transactions = await getTransactions({
      type: 'transfer',
    });

    expect(transactions).toHaveLength(1);

    await deleteTransaction(
      transactions[0].id,
    );

    expect(
      await getAccountBalance(bank.id),
    ).toBe(280000);

    expect(
      await getAccountBalance(cash.id),
    ).toBe(0);
  });
});
