
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createSubscription,
  getSubscription,
  getSubscriptions,
  updateSubscription,
  setSubscriptionActive,
  confirmSubscriptionPayment,
  getSubscriptionHistory,
  getSubscriptionTotals,
  getAnnualSubscriptionCost,
  getMonthlySubscriptionCost,
  deleteSubscription,
} from '../services/subscriptions';

import {
  getCalendarPayments,
  getCalendarSummary,
  getPaymentsForDay,
  getUpcomingPayments,
  getOverduePayments,
  confirmScheduledPayment,
} from '../services/payments';

import {
  createAccount,
  getAccountBalance,
} from '../services/accounts';

import {
  createMonthlyBudget,
  getSafeToSpend,
} from '../services/budgets';

import {
  getTransactions,
} from '../services/transactions';

import {
  createDebt,
  getDebtSummary,
} from '../services/debts';

import {
  today,
  currentMonth,
  addDays,
  getNextPaymentDate,
} from '../utils/dates';

import { toCents } from '../utils/money';

async function prepareSubscription(
  amount = 13.99,
) {
  const account = await createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: toCents(2800),
  });

  const subscription = await createSubscription({
    name: 'Netflix',
    amount: toCents(amount),
    categoryId: 'entertainment',
    accountId: account.id,
    frequency: 'monthly',
    nextPaymentDate: today(),
  });

  return {
    account,
    subscription,
  };
}

describe('Subscription management', () => {
  it('creates a subscription', async () => {
    const { subscription } =
      await prepareSubscription();

    expect(subscription.name).toBe('Netflix');
    expect(subscription.amount).toBe(1399);
    expect(subscription.active).toBe(true);
    expect(subscription.frequency).toBe('monthly');
  });

  it('does not charge the account automatically', async () => {
    const { account } =
      await prepareSubscription();

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);

    expect(
      await getTransactions(),
    ).toHaveLength(0);
  });

  it('updates subscription information', async () => {
    const { subscription } =
      await prepareSubscription();

    await updateSubscription(
      subscription.id,
      {
        name: 'Netflix Premium',
        amount: toCents(19.99),
      },
    );

    const updated = await getSubscription(
      subscription.id,
    );

    expect(updated.name).toBe('Netflix Premium');
    expect(updated.amount).toBe(1999);
  });

  it('deactivates a subscription', async () => {
    const { subscription } =
      await prepareSubscription();

    await setSubscriptionActive(
      subscription.id,
      false,
    );

    expect(
      await getSubscriptions(),
    ).toHaveLength(0);

    expect(
      await getSubscriptions(true),
    ).toHaveLength(1);
  });

  it('reactivates a subscription', async () => {
    const { subscription } =
      await prepareSubscription();

    await setSubscriptionActive(
      subscription.id,
      false,
    );

    await setSubscriptionActive(
      subscription.id,
      true,
    );

    expect(
      await getSubscriptions(),
    ).toHaveLength(1);
  });

  it('rejects invalid subscription amounts', async () => {
    const { account } =
      await prepareSubscription();

    await expect(
      createSubscription({
        name: 'Invalid subscription',
        amount: -100,
        categoryId: 'entertainment',
        accountId: account.id,
        frequency: 'monthly',
        nextPaymentDate: today(),
      }),
    ).rejects.toThrow();
  });

  it('rejects income categories', async () => {
    const { account } =
      await prepareSubscription();

    await expect(
      createSubscription({
        name: 'Invalid subscription',
        amount: 1000,
        categoryId: 'salary',
        accountId: account.id,
        frequency: 'monthly',
        nextPaymentDate: today(),
      }),
    ).rejects.toThrow();
  });

  it('calculates annual subscription costs', async () => {
    const { subscription } =
      await prepareSubscription(20);

    expect(
      getAnnualSubscriptionCost(subscription),
    ).toBe(24000);
  });

  it('calculates monthly subscription costs', async () => {
    const { subscription } =
      await prepareSubscription(20);

    expect(
      getMonthlySubscriptionCost(subscription),
    ).toBe(2000);
  });

  it('calculates different recurrence frequencies', async () => {
    const { subscription } =
      await prepareSubscription(10);

    expect(
      getAnnualSubscriptionCost({
        ...subscription,
        frequency: 'weekly',
      }),
    ).toBe(52000);

    expect(
      getAnnualSubscriptionCost({
        ...subscription,
        frequency: 'quarterly',
      }),
    ).toBe(4000);

    expect(
      getAnnualSubscriptionCost({
        ...subscription,
        frequency: 'yearly',
      }),
    ).toBe(1000);
  });

  it('excludes inactive subscriptions from totals', async () => {
    const { subscription } =
      await prepareSubscription(20);

    await setSubscriptionActive(
      subscription.id,
      false,
    );

    const totals = await getSubscriptionTotals();

    expect(totals.monthly).toBe(0);
    expect(totals.annual).toBe(0);
    expect(totals.activeCount).toBe(0);
  });

  it('deletes an unpaid subscription', async () => {
    const { subscription } =
      await prepareSubscription();

    await deleteSubscription(subscription.id);

    expect(
      await getSubscriptions(true),
    ).toHaveLength(0);
  });
});

describe('Subscription payments', () => {
  it('creates an expense after payment confirmation', async () => {
    const { account, subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(278601);

    const expenses = await getTransactions({
      type: 'expense',
    });

    expect(expenses).toHaveLength(1);
    expect(expenses[0].amount).toBe(1399);
    expect(expenses[0].subscriptionId).toBe(
      subscription.id,
    );
  });

  it('advances the next payment date', async () => {
    const { subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    const updated = await getSubscription(
      subscription.id,
    );

    expect(updated.nextPaymentDate).toBe(
      getNextPaymentDate(
        subscription.nextPaymentDate,
        'monthly',
        subscription.preferredPaymentDay,
      ),
    );
  });

  it('prevents duplicate payment confirmation', async () => {
    const { account, subscription } =
      await prepareSubscription();

    const input = {
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    };

    await confirmSubscriptionPayment(input);

    await expect(
      confirmSubscriptionPayment(input),
    ).rejects.toThrow();

    expect(
      await getAccountBalance(account.id),
    ).toBe(278601);

    expect(
      await getTransactions({
        type: 'expense',
      }),
    ).toHaveLength(1);
  });

  it('prevents simultaneous duplicate payments', async () => {
    const { account, subscription } =
      await prepareSubscription();

    const input = {
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    };

    const results = await Promise.allSettled([
      confirmSubscriptionPayment(input),
      confirmSubscriptionPayment(input),
    ]);

    expect(
      results.filter(
        item => item.status === 'fulfilled',
      ),
    ).toHaveLength(1);

    expect(
      results.filter(
        item => item.status === 'rejected',
      ),
    ).toHaveLength(1);

    expect(
      await getAccountBalance(account.id),
    ).toBe(278601);
  });

  it('allows the actual payment amount to differ', async () => {
    const { account, subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
      amount: toCents(15.99),
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(278401);
  });

  it('allows selecting a different payment account', async () => {
    const { account, subscription } =
      await prepareSubscription();

    const secondAccount = await createAccount({
      name: 'ABB',
      type: 'bank',
      initialBalance: toCents(500),
    });

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
      accountId: secondAccount.id,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(280000);

    expect(
      await getAccountBalance(secondAccount.id),
    ).toBe(48601);
  });

  it('updates Safe to Spend after payment', async () => {
    await createMonthlyBudget(
      currentMonth(),
      toCents(2800),
    );

    const { subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    const summary = await getSafeToSpend(
      currentMonth(),
    );

    expect(summary.allocated).toBe(56000);
    expect(summary.spent).toBe(1399);
    expect(summary.remaining).toBe(54601);
  });

  it('preserves payment history', async () => {
    const { subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    const history =
      await getSubscriptionHistory(
        subscription.id,
      );

    expect(history).toHaveLength(1);
    expect(history[0].amount).toBe(1399);
  });

  it('prevents payments for inactive subscriptions', async () => {
    const { subscription } =
      await prepareSubscription();

    await setSubscriptionActive(
      subscription.id,
      false,
    );

    await expect(
      confirmSubscriptionPayment({
        subscriptionId: subscription.id,
        expectedPaymentDate:
          subscription.nextPaymentDate,
      }),
    ).rejects.toThrow();
  });

  it('prevents deleting subscriptions with payment history', async () => {
    const { subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    await expect(
      deleteSubscription(subscription.id),
    ).rejects.toThrow();
  });

  it('preserves the preferred monthly payment day', async () => {
    const { account } =
      await prepareSubscription();

    const subscription = await createSubscription({
      name: 'Month-end subscription',
      amount: 1000,
      categoryId: 'entertainment',
      accountId: account.id,
      frequency: 'monthly',
      nextPaymentDate: '2025-01-31',
    });

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate: '2025-01-31',
      date: '2025-01-31',
    });

    const february = await getSubscription(
      subscription.id,
    );

    expect(february.nextPaymentDate).toBe(
      '2025-02-28',
    );

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate: '2025-02-28',
      date: '2025-02-28',
    });

    const march = await getSubscription(
      subscription.id,
    );

    expect(march.nextPaymentDate).toBe(
      '2025-03-31',
    );
  });
});

describe('Payment calendar', () => {
  it('displays pending subscription payments', async () => {
    const { subscription } =
      await prepareSubscription();

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item => item.sourceId === subscription.id,
    );

    expect(payment?.amount).toBe(1399);
    expect(payment?.status).toBe('pending');
    expect(payment?.direction).toBe('outgoing');
  });

  it('calculates pending outgoing payments', async () => {
    await prepareSubscription(20);

    const summary = await getCalendarSummary(
      currentMonth(),
    );

    expect(summary.pendingOutgoing).toBe(2000);
    expect(summary.pendingIncoming).toBe(0);
  });

  it('filters payments by calendar day', async () => {
    const { subscription } =
      await prepareSubscription();

    const payments = await getPaymentsForDay(
      today(),
    );

    expect(
      payments.some(
        item => item.sourceId === subscription.id,
      ),
    ).toBe(true);
  });

  it('displays upcoming payments', async () => {
    const { subscription } =
      await prepareSubscription();

    const payments = await getUpcomingPayments();

    expect(
      payments.some(
        item => item.sourceId === subscription.id,
      ),
    ).toBe(true);
  });

  it('identifies overdue subscription payments', async () => {
    const { subscription } =
      await prepareSubscription();

    await updateSubscription(
      subscription.id,
      {
        nextPaymentDate: addDays(today(), -1),
      },
    );

    const payments = await getOverduePayments();

    expect(
      payments.some(
        item => item.sourceId === subscription.id,
      ),
    ).toBe(true);
  });

  it('removes pending payments after deactivation', async () => {
    const { subscription } =
      await prepareSubscription();

    await setSubscriptionActive(
      subscription.id,
      false,
    );

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    expect(
      payments.some(
        item =>
          item.sourceId === subscription.id &&
          item.status === 'pending',
      ),
    ).toBe(false);
  });

  it('confirms a subscription payment from the calendar', async () => {
    const { account, subscription } =
      await prepareSubscription();

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item =>
        item.sourceId === subscription.id &&
        !item.projected,
    );

    expect(payment).toBeDefined();

    await confirmScheduledPayment({
      paymentId: payment!.id,
    });

    expect(
      await getAccountBalance(account.id),
    ).toBe(278601);
  });

  it('preserves paid calendar entries', async () => {
    const { subscription } =
      await prepareSubscription();

    await confirmSubscriptionPayment({
      subscriptionId: subscription.id,
      expectedPaymentDate:
        subscription.nextPaymentDate,
    });

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    expect(
      payments.some(
        item =>
          item.sourceId === subscription.id &&
          item.status === 'paid',
      ),
    ).toBe(true);
  });

  it('displays scheduled debt repayments', async () => {
    const debt = await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(1000),
      existingDebt: true,
      dueDate: today(),
      installmentAmount: toCents(200),
      installmentFrequency: 'monthly',
    });

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item => item.sourceId === debt.id,
    );

    expect(payment?.amount).toBe(20000);
    expect(payment?.direction).toBe('outgoing');
  });

  it('displays expected incoming debt payments', async () => {
    const debt = await createDebt({
      direction: 'receivable',
      personName: 'Murad',
      originalAmount: toCents(300),
      existingDebt: true,
      dueDate: today(),
    });

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item => item.sourceId === debt.id,
    );

    expect(payment?.amount).toBe(30000);
    expect(payment?.direction).toBe('incoming');
  });

  it('records partial scheduled debt payments', async () => {
    const account = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: toCents(2800),
    });

    const debt = await createDebt({
      direction: 'payable',
      personName: 'Bank',
      originalAmount: toCents(1000),
      existingDebt: true,
      dueDate: today(),
      installmentAmount: toCents(200),
      installmentFrequency: 'monthly',
    });

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item =>
        item.sourceId === debt.id &&
        !item.projected,
    );

    expect(payment).toBeDefined();

    await confirmScheduledPayment({
      paymentId: payment!.id,
      accountId: account.id,
      amount: toCents(100),
    });

    const updatedPayments =
      await getCalendarPayments(
        currentMonth(),
      );

    const updated = updatedPayments.find(
      item => item.id === payment!.id,
    );

    expect(updated?.status).toBe('partial');
    expect(updated?.remainingAmount).toBe(10000);

    const summary = await getDebtSummary(
      debt.id,
    );

    expect(summary.remaining).toBe(90000);

    expect(
      await getAccountBalance(account.id),
    ).toBe(270000);
  });

  it('rejects duplicate calendar payment confirmation', async () => {
    const { subscription } =
      await prepareSubscription();

    const payments = await getCalendarPayments(
      currentMonth(),
    );

    const payment = payments.find(
      item =>
        item.sourceId === subscription.id &&
        !item.projected,
    );

    expect(payment).toBeDefined();

    await confirmScheduledPayment({
      paymentId: payment!.id,
    });

    await expect(
      confirmScheduledPayment({
        paymentId: payment!.id,
      }),
    ).rejects.toThrow();
  });
});
