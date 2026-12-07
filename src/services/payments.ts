
import { db } from '../db/database';

import type {
  ScheduledPayment,
  Money,
} from '../db/types';

import {
  today,
  parseDate,
  getMonthStart,
  getMonthEnd,
  getNextPaymentDate,
} from '../utils/dates';

import {
  sumMoney,
  isPositiveMoney,
} from '../utils/money';

import {
  getDebtSummary,
  recordDebtPayment,
} from './debts';

import {
  confirmSubscriptionPayment,
} from './subscriptions';

export interface CalendarPayment {
  id: string;
  sourceId: string;
  sourceType: 'subscription' | 'debt';
  title: string;
  amount: Money;
  remainingAmount: Money;
  dueDate: string;
  direction: 'incoming' | 'outgoing';
  status: 'pending' | 'partial' | 'paid' | 'cancelled';
  overdue: boolean;
  projected: boolean;
}

export interface CalendarSummary {
  month: string;
  payments: CalendarPayment[];
  pendingOutgoing: Money;
  pendingIncoming: Money;
  paidOutgoing: Money;
  paidIncoming: Money;
  overdueCount: number;
}

export interface ConfirmPaymentInput {
  paymentId: string;
  accountId?: string;
  amount?: Money;
  interestAmount?: Money;
  interestCategoryId?: string;
  date?: string;
  note?: string;
}

export async function getScheduledPayment(
  paymentId: string,
): Promise<ScheduledPayment> {
  const payment = await db.scheduledPayments.get(
    paymentId,
  );

  if (!payment) {
    throw new Error('Scheduled payment not found');
  }

  return payment;
}

export async function getPaymentPaidAmount(
  payment: ScheduledPayment,
): Promise<Money> {
  const transactions = await db.transactions.bulkGet(
    payment.transactionIds,
  );

  return sumMoney(
    transactions.map(item => item?.amount ?? 0),
  );
}

export async function syncDebtPayments():
  Promise<void> {
  await db.transaction(
    'rw',
    [
      db.debts,
      db.debtMovements,
      db.scheduledPayments,
      db.transactions,
    ],
    async () => {
      const debts = await db.debts.toArray();

      const now = new Date().toISOString();

      for (const debt of debts) {
        const summary = await getDebtSummary(debt.id);

        const existing = await db.scheduledPayments
          .where('sourceId')
          .equals(debt.id)
          .filter(
            item => item.sourceType === 'debt',
          )
          .toArray();

        const partial = existing.find(
          item => item.status === 'partial',
        );

        if (
          debt.status === 'settled' ||
          summary.remaining <= 0 ||
          !debt.dueDate
        ) {
          for (const payment of existing) {
            if (
              payment.status === 'pending' ||
              payment.status === 'partial'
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

          continue;
        }

        if (partial) {
          continue;
        }

        let dueDate = debt.dueDate;

        const preferredDay = parseDate(
          debt.dueDate,
        ).getDate();

        const paid = existing
          .filter(item => item.status === 'paid')
          .sort(
            (a, b) =>
              b.dueDate.localeCompare(a.dueDate),
          );

        if (
          paid.length > 0 &&
          paid[0].dueDate >= dueDate
        ) {
          if (!debt.installmentFrequency) {
            continue;
          }

          dueDate = getNextPaymentDate(
            paid[0].dueDate,
            debt.installmentFrequency,
            preferredDay,
          );
        }

        const key = `debt:${debt.id}:${dueDate}`;

        for (const payment of existing) {
          if (
            payment.status === 'pending' &&
            payment.occurrenceKey !== key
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

        const matching = existing.find(
          item => item.occurrenceKey === key,
        );

        if (matching?.status === 'paid') {
          continue;
        }

        const amount = Math.min(
          debt.installmentAmount ??
            summary.remaining,
          summary.remaining,
        );

        const payment: ScheduledPayment = {
          id: matching?.id ?? crypto.randomUUID(),
          sourceType: 'debt',
          sourceId: debt.id,
          occurrenceKey: key,
          title: debt.personName,
          direction:
            debt.direction === 'payable'
              ? 'outgoing'
              : 'incoming',
          amount,
          dueDate,
          status: 'pending',
          transactionIds: [],
          createdAt: matching?.createdAt ?? now,
          updatedAt: now,
        };

        await db.scheduledPayments.put(payment);
      }
    },
  );
}

async function toCalendarPayment(
  payment: ScheduledPayment,
): Promise<CalendarPayment> {
  const paidAmount = await getPaymentPaidAmount(
    payment,
  );

  const remainingAmount =
    payment.status === 'paid' ||
    payment.status === 'cancelled'
      ? 0
      : Math.max(
          0,
          payment.amount - paidAmount,
        );

  return {
    id: payment.id,
    sourceId: payment.sourceId,
    sourceType: payment.sourceType,
    title: payment.title,
    amount:
      payment.status === 'paid'
        ? paidAmount
        : payment.amount,
    remainingAmount,
    dueDate: payment.dueDate,
    direction: payment.direction,
    status: payment.status,
    overdue:
      remainingAmount > 0 &&
      payment.dueDate < today(),
    projected: false,
  };
}

export async function getCalendarPayments(
  month: string,
): Promise<CalendarPayment[]> {
  const start = getMonthStart(month);
  const end = getMonthEnd(month);

  await syncDebtPayments();

  const storedPayments = await db.scheduledPayments
    .toArray();

  const payments = await Promise.all(
    storedPayments
      .filter(
        item =>
          item.status !== 'cancelled' &&
          item.dueDate >= start &&
          item.dueDate <= end,
      )
      .map(toCalendarPayment),
  );

  const knownKeys = new Set(
    storedPayments
      .filter(
        item => item.status !== 'cancelled',
      )
      .map(item => item.occurrenceKey),
  );

  const subscriptions = await db.subscriptions
    .toArray();

  for (const subscription of subscriptions) {
    if (!subscription.active) {
      continue;
    }

    let date = subscription.nextPaymentDate;

    const preferredDay =
      subscription.preferredPaymentDay ??
      parseDate(date).getDate();

    while (date <= end) {
      const key =
        `subscription:${subscription.id}:${date}`;

      if (
        date >= start &&
        !knownKeys.has(key)
      ) {
        payments.push({
          id: key,
          sourceId: subscription.id,
          sourceType: 'subscription',
          title: subscription.name,
          amount: subscription.amount,
          remainingAmount: subscription.amount,
          dueDate: date,
          direction: 'outgoing',
          status: 'pending',
          overdue: date < today(),
          projected: true,
        });
      }

      date = getNextPaymentDate(
        date,
        subscription.frequency,
        preferredDay,
      );
    }
  }

  const debts = await db.debts.toArray();

  for (const debt of debts) {
    if (
      debt.status !== 'active' ||
      !debt.installmentFrequency ||
      !debt.installmentAmount ||
      !debt.dueDate
    ) {
      continue;
    }

    const summary = await getDebtSummary(debt.id);

    const pending = storedPayments.find(
      item =>
        item.sourceType === 'debt' &&
        item.sourceId === debt.id &&
        (
          item.status === 'pending' ||
          item.status === 'partial'
        ),
    );

    if (!pending) {
      continue;
    }

    const pendingPaid =
      await getPaymentPaidAmount(pending);

    const pendingRemaining = Math.max(
      0,
      pending.amount - pendingPaid,
    );

    let remaining = Math.max(
      0,
      summary.remaining - pendingRemaining,
    );

    const preferredDay = parseDate(
      debt.dueDate,
    ).getDate();

    let date = getNextPaymentDate(
      pending.dueDate,
      debt.installmentFrequency,
      preferredDay,
    );

    while (
      date <= end &&
      remaining > 0
    ) {
      const amount = Math.min(
        debt.installmentAmount,
        remaining,
      );

      const key = `debt:${debt.id}:${date}`;

      if (
        date >= start &&
        !knownKeys.has(key)
      ) {
        payments.push({
          id: key,
          sourceId: debt.id,
          sourceType: 'debt',
          title: debt.personName,
          amount,
          remainingAmount: amount,
          dueDate: date,
          direction:
            debt.direction === 'payable'
              ? 'outgoing'
              : 'incoming',
          status: 'pending',
          overdue: date < today(),
          projected: true,
        });
      }

      remaining -= amount;

      date = getNextPaymentDate(
        date,
        debt.installmentFrequency,
        preferredDay,
      );
    }
  }

  return payments.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      a.title.localeCompare(b.title),
  );
}

export async function getCalendarSummary(
  month: string,
): Promise<CalendarSummary> {
  const payments = await getCalendarPayments(month);

  const pending = payments.filter(
    item =>
      item.status === 'pending' ||
      item.status === 'partial',
  );

  const paid = payments.filter(
    item => item.status === 'paid',
  );

  return {
    month,
    payments,

    pendingOutgoing: sumMoney(
      pending
        .filter(
          item => item.direction === 'outgoing',
        )
        .map(item => item.remainingAmount),
    ),

    pendingIncoming: sumMoney(
      pending
        .filter(
          item => item.direction === 'incoming',
        )
        .map(item => item.remainingAmount),
    ),

    paidOutgoing: sumMoney([
      ...paid
        .filter(
          item => item.direction === 'outgoing',
        )
        .map(item => item.amount),
      ...pending
        .filter(
          item =>
            item.direction === 'outgoing' &&
            item.status === 'partial',
        )
        .map(
          item => item.amount - item.remainingAmount,
        ),
    ]),

    paidIncoming: sumMoney([
      ...paid
        .filter(
          item => item.direction === 'incoming',
        )
        .map(item => item.amount),
      ...pending
        .filter(
          item =>
            item.direction === 'incoming' &&
            item.status === 'partial',
        )
        .map(
          item => item.amount - item.remainingAmount,
        ),
    ]),

    overdueCount: payments.filter(
      item => item.overdue,
    ).length,
  };
}

export async function getPaymentsForDay(
  date: string,
): Promise<CalendarPayment[]> {
  parseDate(date);

  const payments = await getCalendarPayments(
    date.slice(0, 7),
  );

  return payments.filter(
    item => item.dueDate === date,
  );
}

export async function getOverduePayments():
  Promise<CalendarPayment[]> {
  await syncDebtPayments();

  const payments = await db.scheduledPayments
    .filter(
      item =>
        (
          item.status === 'pending' ||
          item.status === 'partial'
        ) &&
        item.dueDate < today(),
    )
    .toArray();

  const result = await Promise.all(
    payments.map(toCalendarPayment),
  );

  return result.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate),
  );
}

export async function getUpcomingPayments(
  limit = 5,
): Promise<CalendarPayment[]> {
  await syncDebtPayments();

  const payments = await db.scheduledPayments
    .filter(
      item =>
        item.status === 'pending' ||
        item.status === 'partial',
    )
    .toArray();

  const result = await Promise.all(
    payments.map(toCalendarPayment),
  );

  return result
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate),
    )
    .slice(0, limit);
}

export async function confirmScheduledPayment(
  input: ConfirmPaymentInput,
): Promise<void> {
  const payment = await getScheduledPayment(
    input.paymentId,
  );

  if (payment.sourceType === 'subscription') {
    await confirmSubscriptionPayment({
      subscriptionId: payment.sourceId,
      expectedPaymentDate: payment.dueDate,
      accountId: input.accountId,
      amount: input.amount,
      date: input.date,
      note: input.note,
    });

    return;
  }

  if (!input.accountId) {
    throw new Error('Account is required');
  }

  const accountId = input.accountId;

  await db.transaction(
    'rw',
    [
      db.scheduledPayments,
      db.debts,
      db.debtMovements,
      db.transactions,
      db.accounts,
      db.categories,
      db.budgets,
    ],
    async () => {
      const current = await getScheduledPayment(
        input.paymentId,
      );

      if (
        current.status !== 'pending' &&
        current.status !== 'partial'
      ) {
        throw new Error(
          'Payment is already completed or cancelled',
        );
      }

      const summary = await getDebtSummary(
        current.sourceId,
      );

      const paidAmount =
        await getPaymentPaidAmount(current);

      const remainingPayment = Math.max(
        0,
        current.amount - paidAmount,
      );

      const interest = input.interestAmount ?? 0;

      const principal = input.amount ??
        Math.min(
          remainingPayment,
          summary.remaining,
        );

      if (
        !isPositiveMoney(principal) ||
        principal > summary.remaining ||
        principal > remainingPayment
      ) {
        throw new Error('Invalid principal payment');
      }

      const movement = await recordDebtPayment({
        debtId: current.sourceId,
        accountId,
        principalAmount: principal,
        interestAmount: interest,
        interestCategoryId:
          input.interestCategoryId,
        date: input.date,
        note: input.note,
      });

      const principalTransactions =
        await db.transactions.bulkGet(
          movement.transactionIds,
        );

      const principalIds = principalTransactions
        .filter(
          item =>
            item?.type === 'debt_repayment' ||
            item?.type === 'debt_collection',
        )
        .map(item => item!.id);

      for (const id of movement.transactionIds) {
        await db.transactions.update(id, {
          scheduledPaymentId: current.id,
        });
      }

      const totalPaid = sumMoney([
        paidAmount,
        principal,
      ]);

      const completed =
        totalPaid >= current.amount ||
        principal === summary.remaining;

      await db.scheduledPayments.update(
        current.id,
        {
          status: completed
            ? 'paid'
            : 'partial',
          transactionIds: [
            ...current.transactionIds,
            ...principalIds,
          ],
          paidAt: completed
            ? input.date ?? today()
            : undefined,
          updatedAt: new Date().toISOString(),
        },
      );
    },
  );

  await syncDebtPayments();
}
