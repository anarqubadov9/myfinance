
import type {
  Language,
  Category,
  CategoryType,
  AccountType,
  TransactionType,
  Recurrence,
  ScheduledPayment,
  DebtDirection,
} from '../db/types';

import {
  translate,
} from './translations';

import type {
  TranslationKey,
} from './translations';

import {
  parseDate,
  getMonthStart,
} from '../utils/dates';

const defaultCategories: Record<
  string,
  TranslationKey
> = {
  necessities: 'necessities',
  entertainment: 'entertainment',
  savings: 'savings',
  investment: 'investment',
  salary: 'salary',
  'other-income': 'otherIncome',
};

export function getCategoryName(
  category: Category,
  language: Language,
): string {
  const key = defaultCategories[category.id];

  if (!key) {
    return category.name;
  }

  const originalName = translate('az', key);

  if (category.name !== originalName) {
    return category.name;
  }

  return translate(language, key);
}

const accountTypeKeys: Record<
  AccountType,
  TranslationKey
> = {
  bank: 'bank',
  cash: 'cash',
  savings: 'savings',
  investment: 'investment',
};

export function getAccountTypeName(
  type: AccountType,
  language: Language,
): string {
  return translate(
    language,
    accountTypeKeys[type],
  );
}

const categoryTypeKeys: Record<
  CategoryType,
  TranslationKey
> = {
  income: 'income',
  expense: 'expense',
  savings: 'savings',
  investment: 'investment',
};

export function getCategoryTypeName(
  type: CategoryType,
  language: Language,
): string {
  return translate(
    language,
    categoryTypeKeys[type],
  );
}

const transactionTypeKeys: Record<
  TransactionType,
  TranslationKey
> = {
  income: 'income',
  expense: 'expense',
  transfer: 'transfer',
  adjustment: 'adjustment',
  debt_received: 'debtReceived',
  debt_given: 'debtGiven',
  debt_repayment: 'debtRepayment',
  debt_collection: 'debtCollection',
  investment_valuation: 'investmentValuation',
};

export function getTransactionTypeName(
  type: TransactionType,
  language: Language,
): string {
  return translate(
    language,
    transactionTypeKeys[type],
  );
}

const recurrenceKeys: Record<
  Recurrence,
  TranslationKey
> = {
  weekly: 'weekly',
  monthly: 'monthly',
  quarterly: 'quarterly',
  yearly: 'yearly',
};

export function getRecurrenceName(
  frequency: Recurrence,
  language: Language,
): string {
  return translate(
    language,
    recurrenceKeys[frequency],
  );
}

const paymentStatusKeys: Record<
  ScheduledPayment['status'],
  TranslationKey
> = {
  pending: 'pending',
  partial: 'partial',
  paid: 'paid',
  cancelled: 'cancelled',
};

export function getPaymentStatusName(
  status: ScheduledPayment['status'],
  language: Language,
  overdue = false,
): string {
  if (
    overdue &&
    (status === 'pending' ||
      status === 'partial')
  ) {
    return translate(language, 'overdue');
  }

  return translate(
    language,
    paymentStatusKeys[status],
  );
}

export function getPaymentDirectionName(
  direction: ScheduledPayment['direction'],
  language: Language,
): string {
  return translate(
    language,
    direction === 'incoming'
      ? 'incoming'
      : 'outgoing',
  );
}

export function getDebtDirectionName(
  direction: DebtDirection,
  language: Language,
): string {
  return translate(
    language,
    direction === 'payable'
      ? 'myDebts'
      : 'owedToMe',
  );
}

export function getDebtStatusName(
  status: 'active' | 'settled',
  language: Language,
): string {
  return translate(
    language,
    status === 'active'
      ? 'active'
      : 'settled',
  );
}

export function getBudgetStatusName(
  status: 'open' | 'closed',
  language: Language,
): string {
  return translate(language, status);
}

const monthKeys: TranslationKey[] = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

export function getMonthName(
  month: string,
  language: Language,
): string {
  const date = parseDate(
    getMonthStart(month),
  );

  return translate(
    language,
    monthKeys[date.getMonth()],
  );
}

export function formatMonthYear(
  month: string,
  language: Language,
): string {
  const date = parseDate(
    getMonthStart(month),
  );

  return `${getMonthName(
    month,
    language,
  )} ${date.getFullYear()}`;
}

export function formatLocalizedDate(
  value: string,
  language: Language,
): string {
  const date = parseDate(value);

  const day = date.getDate();

  const month = translate(
    language,
    monthKeys[date.getMonth()],
  );

  const year = date.getFullYear();

  return language === 'az'
    ? `${day} ${month} ${year}`
    : `${month} ${day}, ${year}`;
}

const weekdayKeys: TranslationKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export function getWeekdayNames(
  language: Language,
): string[] {
  return weekdayKeys.map(
    key => translate(language, key),
  );
}

export function getWeekdayName(
  value: string,
  language: Language,
): string {
  const date = parseDate(value);

  const index = (date.getDay() + 6) % 7;

  return translate(
    language,
    weekdayKeys[index],
  );
}

export function formatLocalizedDateTime(
  value: string,
  language: Language,
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const locale =
    language === 'az'
      ? 'az-AZ'
      : 'en-GB';

  return new Intl.DateTimeFormat(
    locale,
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    },
  ).format(date);
}
