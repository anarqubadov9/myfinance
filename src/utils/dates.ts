
import type { Recurrence } from '../db/types';

export function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Invalid date');
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);

  if (toDateString(date) !== value) {
    throw new Error('Invalid date');
  }

  return date;
}

export function today(): string {
  return toDateString(new Date());
}

export function currentMonth(): string {
  return today().slice(0, 7);
}

export function getMonthKey(date: string): string {
  parseDate(date);
  return date.slice(0, 7);
}

export function getMonthStart(month: string): string {
  const value = `${month}-01`;
  parseDate(value);
  return value;
}

export function getNextMonth(month: string): string {
  const date = parseDate(getMonthStart(month));
  date.setMonth(date.getMonth() + 1);
  return toDateString(date).slice(0, 7);
}

export function getPreviousMonth(month: string): string {
  const date = parseDate(getMonthStart(month));
  date.setMonth(date.getMonth() - 1);
  return toDateString(date).slice(0, 7);
}

export function getMonthEnd(month: string): string {
  const date = parseDate(getMonthStart(getNextMonth(month)));
  date.setDate(date.getDate() - 1);
  return toDateString(date);
}

export function getDaysInMonth(month: string): number {
  return parseDate(getMonthEnd(month)).getDate();
}

export function getRemainingDays(
  month: string,
  referenceDate: string = today(),
): number {
  const date = parseDate(referenceDate);
  const referenceMonth = getMonthKey(referenceDate);
  const totalDays = getDaysInMonth(month);

  if (referenceMonth < month) {
    return totalDays;
  }

  if (referenceMonth > month) {
    return 0;
  }

  return totalDays - date.getDate() + 1;
}

export function addDays(
  value: string,
  days: number,
): string {
  if (!Number.isInteger(days)) {
    throw new Error('Invalid number of days');
  }

  const date = parseDate(value);
  date.setDate(date.getDate() + days);
  return toDateString(date);
}

export function addMonths(
  value: string,
  months: number,
  preferredDay?: number,
): string {
  if (!Number.isInteger(months)) {
    throw new Error('Invalid number of months');
  }

  const date = parseDate(value);
  const originalDay = preferredDay ?? date.getDate();

  if (
    !Number.isInteger(originalDay) ||
    originalDay < 1 ||
    originalDay > 31
  ) {
    throw new Error('Invalid preferred day');
  }

  date.setDate(1);
  date.setMonth(date.getMonth() + months);

  const lastDay = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
  ).getDate();

  date.setDate(Math.min(originalDay, lastDay));

  return toDateString(date);
}

export function getNextPaymentDate(
  value: string,
  frequency: Recurrence,
  preferredDay?: number,
): string {
  switch (frequency) {
    case 'weekly':
      return addDays(value, 7);

    case 'monthly':
      return addMonths(value, 1, preferredDay);

    case 'quarterly':
      return addMonths(value, 3, preferredDay);

    case 'yearly':
      return addMonths(value, 12, preferredDay);
  }
}

export function isOverdue(
  dueDate: string,
  referenceDate: string = today(),
): boolean {
  parseDate(dueDate);
  parseDate(referenceDate);
  return dueDate < referenceDate;
}

export function formatDate(value: string): string {
  const date = parseDate(value);

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');

  return `${day}.${month}.${date.getFullYear()}`;
}

export function isDateInMonth(
  date: string,
  month: string,
): boolean {
  return getMonthKey(date) === month;
}
