
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createAccount,
  getAccountBalance,
  transferBetweenAccounts,
} from '../services/accounts';

import {
  getInvestmentSummary,
  getInvestments,
  getInvestmentHistory,
  updateInvestmentValue,
  deleteInvestmentValuation,
  getInvestmentTotals,
} from '../services/investments';

import {
  getTransactions,
} from '../services/transactions';

import {
  getNetWorthAmount,
} from '../services/networth';

import { toCents } from '../utils/money';

async function prepareInvestment(
  balance = 5000,
) {
  return createAccount({
    name: 'Investment',
    type: 'investment',
    initialBalance: toCents(balance),
  });
}

describe('Investment management', () => {
  it('creates an investment account', async () => {
    const account = await prepareInvestment();

    const summary = await getInvestmentSummary(
      account.id,
    );

    expect(summary.initialValue).toBe(500000);
    expect(summary.currentValue).toBe(500000);
    expect(summary.totalContributions).toBe(0);
    expect(summary.totalValuationChange).toBe(0);
  });

  it('records investment contributions', async () => {
    const investment = await prepareInvestment();

    const bank = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: toCents(2800),
    });

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: investment.id,
      amount: toCents(420),
      categoryId: 'investment',
    });

    const summary = await getInvestmentSummary(
      investment.id,
    );

    expect(summary.totalContributions).toBe(42000);
    expect(summary.currentValue).toBe(542000);
    expect(summary.netContributions).toBe(542000);

    expect(
      await getAccountBalance(bank.id),
    ).toBe(238000);
  });

  it('records investment withdrawals', async () => {
    const investment = await prepareInvestment();

    const bank = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: investment.id,
      toAccountId: bank.id,
      amount: toCents(500),
    });

    const summary = await getInvestmentSummary(
      investment.id,
    );

    expect(summary.totalWithdrawals).toBe(50000);
    expect(summary.currentValue).toBe(450000);
    expect(summary.netContributions).toBe(450000);
    expect(summary.returnPercentage).toBeNull();

    expect(
      await getAccountBalance(bank.id),
    ).toBe(50000);
  });

  it('records investment value increases', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5500),
    });

    const summary = await getInvestmentSummary(
      account.id,
    );

    expect(summary.currentValue).toBe(550000);
    expect(summary.totalValuationChange).toBe(50000);
    expect(summary.returnPercentage).toBe(10);
  });

  it('records investment value decreases', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(4500),
    });

    const summary = await getInvestmentSummary(
      account.id,
    );

    expect(summary.currentValue).toBe(450000);
    expect(summary.totalValuationChange).toBe(-50000);
    expect(summary.returnPercentage).toBe(-10);
  });

  it('preserves multiple investment valuations', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5500),
    });

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5300),
    });

    const summary = await getInvestmentSummary(
      account.id,
    );

    expect(summary.currentValue).toBe(530000);
    expect(summary.totalValuationChange).toBe(30000);

    const history = await getInvestmentHistory(
      account.id,
    );

    expect(history).toHaveLength(2);
  });

  it('does not classify valuation increases as income', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5500),
    });

    expect(
      await getTransactions({
        type: 'income',
      }),
    ).toHaveLength(0);

    expect(
      await getTransactions({
        type: 'investment_valuation',
      }),
    ).toHaveLength(1);
  });

  it('does not classify valuation decreases as expenses', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(4500),
    });

    expect(
      await getTransactions({
        type: 'expense',
      }),
    ).toHaveLength(0);
  });

  it('rejects negative market values', async () => {
    const account = await prepareInvestment();

    await expect(
      updateInvestmentValue({
        accountId: account.id,
        marketValue: -10000,
      }),
    ).rejects.toThrow();
  });

  it('supports zero investment value', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: 0,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(0);
  });

  it('does not create duplicate unchanged valuations', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5000),
    });

    expect(
      await getInvestmentHistory(account.id),
    ).toHaveLength(0);
  });

  it('rejects valuation of ordinary bank accounts', async () => {
    const account = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: 100000,
    });

    await expect(
      updateInvestmentValue({
        accountId: account.id,
        marketValue: 120000,
      }),
    ).rejects.toThrow();
  });

  it('reverses the latest investment valuation', async () => {
    const account = await prepareInvestment();

    const valuation = await updateInvestmentValue({
      accountId: account.id,
      marketValue: toCents(5500),
    });

    expect(valuation).toBeDefined();

    await deleteInvestmentValuation(
      valuation!.id,
    );

    expect(
      await getAccountBalance(account.id),
    ).toBe(500000);

    expect(
      await getInvestmentHistory(account.id),
    ).toHaveLength(0);
  });

  it('lists investment accounts', async () => {
    await prepareInvestment();

    await createAccount({
      name: 'Second Investment',
      type: 'investment',
      initialBalance: 200000,
    });

    await createAccount({
      name: 'Bank',
      type: 'bank',
      initialBalance: 100000,
    });

    expect(
      await getInvestments(),
    ).toHaveLength(2);
  });

  it('calculates total investment values', async () => {
    const first = await prepareInvestment();

    await createAccount({
      name: 'Second Investment',
      type: 'investment',
      initialBalance: 300000,
    });

    await updateInvestmentValue({
      accountId: first.id,
      marketValue: 550000,
    });

    const totals = await getInvestmentTotals();

    expect(totals.totalInitialValue).toBe(800000);
    expect(totals.totalCurrentValue).toBe(850000);
    expect(totals.totalValuationChange).toBe(50000);
    expect(totals.accountCount).toBe(2);
  });

  it('preserves net worth after investment contributions', async () => {
    const investment = await prepareInvestment();

    const bank = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: 280000,
    });

    const before = await getNetWorthAmount();

    await transferBetweenAccounts({
      fromAccountId: bank.id,
      toAccountId: investment.id,
      amount: 42000,
      categoryId: 'investment',
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(before);
  });

  it('updates net worth after investment losses', async () => {
    const account = await prepareInvestment();

    await updateInvestmentValue({
      accountId: account.id,
      marketValue: 400000,
    });

    expect(
      await getNetWorthAmount(),
    ).toBe(400000);
  });

  it('preserves portfolio value during internal transfers', async () => {
    const first = await prepareInvestment();

    const second = await createAccount({
      name: 'Second Investment',
      type: 'investment',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: first.id,
      toAccountId: second.id,
      amount: 100000,
    });

    const totals = await getInvestmentTotals();

    expect(totals.totalCurrentValue).toBe(500000);
    expect(totals.totalNetContributions).toBe(500000);
  });
});
