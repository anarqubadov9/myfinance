
import { db } from '../db/database';

import type {
  Subscription,
  ScheduledPayment,
  Transaction,
  Money,
  Recurrence,
} from '../db/types';

import {
  isPositiveMoney,
  sumMoney,
} from '../utils/money';

import {
  today,
  parseDate,
  getNextPaymentDate,
} from '../utils/dates';

import { getAccount } from './accounts';
import { ensureMonthIsOpen } from './transactions';

export interface SubscriptionInput {
  name: string;
  amount: Money;
  categoryId: string;
  subcategoryId?: string;
  accountId: string;
  frequency: Recurrence;
  nextPaymentDate: string;
  note?: string;
}

export interface ConfirmSubscriptionInput {
  subscriptionId: string;
  accountId?: string;
  date?: string;
  amount?: Money;
  expectedPaymentDate: string;
  note?: string;
}

const validFrequencies: Recurrence[] = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
];

async function validateSubscription(
  input: SubscriptionInput,
): Promise<void> {
  if (!input.name.trim()) {
    throw new Error('Subscription name is required');
  }

  if (!isPositiveMoney(input.amount)) {
    throw new Error('Invalid subscription amount');
  }

  if (!validFrequencies.includes(input.frequency)) {
    throw new Error('Invalid payment frequency');
  }

  parseDate(input.nextPaymentDate);

  const account = await getAccount(input.accountId);

  if (account.archived) {
    throw new Error('Account is archived');
  }

  const category = await db.categories.get(
    input.categoryId,
  );

  if (
    !category ||
    category.archived ||
    category.parentId ||
    category.type !== 'expense'
  ) {
    throw new Error('Invalid subscription category');
  }

  if (input.subcategoryId) {
    const subcategory = await db.categories.get(
      input.subcategoryId,
    );

    if (
      !subcategory ||
      subcategory.archived ||
      subcategory.parentId !== category.id ||
      subcategory.type !== 'expense'
    ) {
      throw new Error('Invalid subcategory');
    }
  }
}

export async function getSubscription(
  subscriptionId: string,
): Promise<Subscription> {
  const subscription = await db.subscriptions.get(
    subscriptionId,
  );

  if (!subscription) {
    throw new Error('Subscription not found');
  }

  return subscription;
}

export async function getSubscriptions(
  includeInactive = false,
): Promise<Subscription[]> {
  const subscriptions =
    await db.subscriptions.toArray();

  return subscriptions
    .filter(
      item => includeInactive || item.active,
    )
    .sort(
      (a, b) =>
        a.nextPaymentDate.localeCompare(
          b.nextPaymentDate,
        ),
    );
}

function occurrenceKey(
  subscriptionId: string,
  date: string,
): string {
  return `subscription:${subscriptionId}:${date}`;
}

async function syncScheduledPayment(
  subscription: Subscription,
): Promise<void> {
  const payments = await db.scheduledPayments
    .where('sourceId')
    .equals(subscription.id)
    .filter(
      item => item.sourceType === 'subscription',
    )
    .toArray();

  const key = occurrenceKey(
    subscription.id,
    subscription.nextPaymentDate,
  );

  const now = new Date().toISOString();

  for (const payment of payments) {
    if (
      payment.status === 'pending' &&
      (
        !subscription.active ||
        payment.occurrenceKey !== key
      )
    ) {
      await db.scheduledPayments.update(
        payment.id,
        {
          status: 'cancelled',
          updatedAt: now,
        },
      );
    }
  }

  if (!subscription.active) {
    return;
  }

  const existing = payments.find(
    item => item.occurrenceKey === key,
  );

  if (existing?.status === 'paid') {
    throw new Error('Payment already recorded');
  }

  const payment: ScheduledPayment = {
    id: existing?.id ?? crypto.randomUUID(),
    sourceType: 'subscription',
    sourceId: subscription.id,
    occurrenceKey: key,
    title: subscription.name,
    direction: 'outgoing',
    amount: subscription.amount,
    dueDate: subscription.nextPaymentDate,
    status: 'pending',
    transactionIds: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.scheduledPayments.put(payment);
}

export async function createSubscription(
  input: SubscriptionInput,
): Promise<Subscription> {
  return db.transaction(
    'rw',
    [
      db.subscriptions,
      db.accounts,
      db.categories,
      db.scheduledPayments,
    ],
    async () => {
      await validateSubscription(input);

      const now = new Date().toISOString();

      const subscription: Subscription = {
        id: crypto.randomUUID(),
        name: input.name.trim(),
        amount: input.amount,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId,
        accountId: input.accountId,
        frequency: input.frequency,
        nextPaymentDate: input.nextPaymentDate,
        preferredPaymentDay: parseDate(
          input.nextPaymentDate,
        ).getDate(),
        active: true,
        note: input.note?.trim(),
        createdAt: now,
        updatedAt: now,
      };

      await db.subscriptions.add(subscription);

      await syncScheduledPayment(subscription);

      return subscription;
    },
  );
}

export async function updateSubscription(
  subscriptionId: string,
  changes: Partial<SubscriptionInput>,
): Promise<Subscription> {
  return db.transaction(
    'rw',
    [
      db.subscriptions,
      db.accounts,
      db.categories,
      db.scheduledPayments,
    ],
    async () => {
      const existing = await getSubscription(
        subscriptionId,
      );

      const updated: Subscription = {
        ...existing,
        ...changes,
        updatedAt: new Date().toISOString(),
      };

      updated.name = updated.name.trim();

      if (
        changes.categoryId !== undefined &&
        changes.categoryId !== existing.categoryId &&
        !('subcategoryId' in changes)
      ) {
        updated.subcategoryId = undefined;
      }

      if (changes.nextPaymentDate !== undefined) {
        updated.preferredPaymentDay = parseDate(
          changes.nextPaymentDate,
        ).getDate();
      }

      await validateSubscription(updated);

      await db.subscriptions.put(updated);

      await syncScheduledPayment(updated);

      return updated;
    },
  );
}

export async function setSubscriptionActive(
  subscriptionId: string,
  active: boolean,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.subscriptions,
      db.accounts,
      db.categories,
      db.scheduledPayments,
    ],
    async () => {
      const subscription = await getSubscription(
        subscriptionId,
      );

      if (active) {
        await validateSubscription(subscription);
      }

      const updated: Subscription = {
        ...subscription,
        active,
        updatedAt: new Date().toISOString(),
      };

      await db.subscriptions.put(updated);

      await syncScheduledPayment(updated);
    },
  );
}

export async function confirmSubscriptionPayment(
  input: ConfirmSubscriptionInput,
): Promise<Transaction> {
  const date = input.date ?? today();

  parseDate(date);

  if (date > today()) {
    throw new Error('Future payment is not allowed');
  }

  return db.transaction(
    'rw',
    [
      db.subscriptions,
      db.scheduledPayments,
      db.transactions,
      db.accounts,
      db.categories,
      db.budgets,
    ],
    async () => {
      const subscription = await getSubscription(
        input.subscriptionId,
      );

      if (!subscription.active) {
        throw new Error('Subscription is inactive');
      }

      if (
        subscription.nextPaymentDate !==
        input.expectedPaymentDate
      ) {
        throw new Error(
          'Payment date has changed or payment was already recorded',
        );
      }

      await ensureMonthIsOpen(date);

      const amount =
        input.amount ?? subscription.amount;

      const accountId =
        input.accountId ?? subscription.accountId;

      await validateSubscription({
        ...subscription,
        amount,
        accountId,
      });

      const key = occurrenceKey(
        subscription.id,
        subscription.nextPaymentDate,
      );

      const payment = await db.scheduledPayments
        .where('occurrenceKey')
        .equals(key)
        .first();

      if (!payment || payment.status !== 'pending') {
        throw new Error(
          'Payment is unavailable or already recorded',
        );
      }

      const now = new Date().toISOString();

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        type: 'expense',
        amount,
        accountId,
        categoryId: subscription.categoryId,
        subcategoryId: subscription.subcategoryId,
        subscriptionId: subscription.id,
        scheduledPaymentId: payment.id,
        date,
        note: input.note?.trim() || subscription.name,
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(transaction);

      await db.scheduledPayments.update(
        payment.id,
        {
          status: 'paid',
          transactionIds: [transaction.id],
          paidAt: date,
          updatedAt: now,
        },
      );

      const nextPaymentDate = getNextPaymentDate(
        subscription.nextPaymentDate,
        subscription.frequency,
        subscription.preferredPaymentDay ??
          parseDate(
            subscription.nextPaymentDate,
          ).getDate(),
      );

      const updated: Subscription = {
        ...subscription,
        nextPaymentDate,
        updatedAt: now,
      };

      await db.subscriptions.put(updated);

      await syncScheduledPayment(updated);

      return transaction;
    },
  );
}

export async function getSubscriptionHistory(
  subscriptionId: string,
): Promise<Transaction[]> {
  const transactions = await db.transactions
    .where('subscriptionId')
    .equals(subscriptionId)
    .toArray();

  return transactions.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export function getAnnualSubscriptionCost(
  subscription: Subscription,
): Money {
  let multiplier: number;

  switch (subscription.frequency) {
    case 'weekly':
      multiplier = 52;
      break;

    case 'monthly':
      multiplier = 12;
      break;

    case 'quarterly':
      multiplier = 4;
      break;

    case 'yearly':
      multiplier = 1;
      break;
  }

  const amount = subscription.amount * multiplier;

  if (!Number.isSafeInteger(amount)) {
    throw new Error('Annual amount exceeds safe limit');
  }

  return amount;
}

export function getMonthlySubscriptionCost(
  subscription: Subscription,
): Money {
  return Math.round(
    getAnnualSubscriptionCost(subscription) / 12,
  );
}

export async function getSubscriptionTotals():
  Promise<{
    monthly: Money;
    annual: Money;
    activeCount: number;
  }> {
  const subscriptions = await getSubscriptions();

  const annual = sumMoney(
    subscriptions.map(
      getAnnualSubscriptionCost,
    ),
  );

  return {
    monthly: Math.round(annual / 12),
    annual,
    activeCount: subscriptions.length,
  };
}

export async function deleteSubscription(
  subscriptionId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.subscriptions,
      db.transactions,
      db.scheduledPayments,
    ],
    async () => {
      await getSubscription(subscriptionId);

      const history = await getSubscriptionHistory(
        subscriptionId,
      );

      const payments = await db.scheduledPayments
        .where('sourceId')
        .equals(subscriptionId)
        .filter(
          item => item.sourceType === 'subscription',
        )
        .toArray();

      if (
        history.length > 0 ||
        payments.some(
          item =>
            item.status === 'paid' ||
            item.status === 'partial' ||
            item.transactionIds.length > 0,
        )
      ) {
        throw new Error(
          'Subscription has payment history. Deactivate it instead.',
        );
      }

      await db.scheduledPayments.bulkDelete(
        payments.map(item => item.id),
      );

      await db.subscriptions.delete(subscriptionId);
    },
  );
}
