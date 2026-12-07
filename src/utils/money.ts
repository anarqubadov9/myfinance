
import type { Money } from '../db/types';

export function toCents(value: string | number): Money {
  const normalized = String(value).trim().replace(',', '.');

  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Invalid money amount');
  }

  const negative = normalized.startsWith('-');
  const absolute = normalized.replace(/^-/, '');
  const [whole, fraction = ''] = absolute.split('.');

  const cents =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'));

  if (!Number.isSafeInteger(cents)) {
    throw new Error('Amount exceeds safe limit');
  }

  return negative ? -cents : cents;
}

export function toEuros(cents: Money): number {
  return cents / 100;
}

export function formatMoney(cents: Money): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(toEuros(cents));
}

export function formatMoneyInput(cents: Money): string {
  return toEuros(cents).toFixed(2).replace('.', ',');
}

export function isValidMoney(cents: Money): boolean {
  return Number.isSafeInteger(cents);
}

export function isPositiveMoney(cents: Money): boolean {
  return isValidMoney(cents) && cents > 0;
}

export function sumMoney(amounts: Money[]): Money {
  let total = 0;

  for (const amount of amounts) {
    if (!isValidMoney(amount)) {
      throw new Error('Invalid money amount');
    }

    total += amount;

    if (!Number.isSafeInteger(total)) {
      throw new Error('Total exceeds safe limit');
    }
  }

  return total;
}

export function calculatePercentage(
  amount: Money,
  total: Money,
): number {
  if (total === 0) {
    return 0;
  }

  return (amount / total) * 100;
}

export function calculateAmountFromPercentage(
  total: Money,
  percentage: number,
): Money {
  if (!isValidMoney(total) || !Number.isFinite(percentage)) {
    throw new Error('Invalid percentage calculation');
  }

  const result = Math.round(total * (percentage / 100));

  if (!isValidMoney(result)) {
    throw new Error('Amount exceeds safe limit');
  }

  return result;
}

export function formatPercentage(value: number): string {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value) + '%';
}

export function calculateDailyLimit(
  remaining: Money,
  remainingDays: number,
): Money {
  if (
    !isValidMoney(remaining) ||
    !Number.isInteger(remainingDays) ||
    remaining <= 0 ||
    remainingDays <= 0
  ) {
    return 0;
  }

  return Math.floor(remaining / remainingDays);
}
