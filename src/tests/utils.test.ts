
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  toCents,
  toEuros,
  isValidMoney,
  isPositiveMoney,
  sumMoney,
  calculatePercentage,
  calculateAmountFromPercentage,
  calculateDailyLimit,
} from '../utils/money';

import {
  parseDate,
  getMonthKey,
  getMonthStart,
  getMonthEnd,
  getNextMonth,
  getPreviousMonth,
  getDaysInMonth,
  getRemainingDays,
  addDays,
  addMonths,
  getNextPaymentDate,
  isOverdue,
  formatDate,
  isDateInMonth,
} from '../utils/dates';

describe('Money utilities', () => {
  it('converts euros to cents', () => {
    expect(toCents('2800')).toBe(280000);
    expect(toCents('13.99')).toBe(1399);
    expect(toCents('13,99')).toBe(1399);
    expect(toCents('0.01')).toBe(1);
    expect(toCents('-25.50')).toBe(-2550);
  });

  it('converts cents to euros', () => {
    expect(toEuros(280000)).toBe(2800);
    expect(toEuros(1399)).toBe(13.99);
    expect(toEuros(-2550)).toBe(-25.5);
  });

  it('rejects invalid monetary inputs', () => {
    expect(() => toCents('abc')).toThrow();
    expect(() => toCents('12.345')).toThrow();
    expect(() => toCents('')).toThrow();
    expect(() => toCents('Infinity')).toThrow();
  });

  it('validates integer monetary values', () => {
    expect(isValidMoney(100)).toBe(true);
    expect(isValidMoney(-100)).toBe(true);
    expect(isValidMoney(0)).toBe(true);
    expect(isValidMoney(1.5)).toBe(false);
    expect(isValidMoney(NaN)).toBe(false);
    expect(isValidMoney(Infinity)).toBe(false);
  });

  it('validates positive monetary values', () => {
    expect(isPositiveMoney(100)).toBe(true);
    expect(isPositiveMoney(0)).toBe(false);
    expect(isPositiveMoney(-100)).toBe(false);
  });

  it('adds monetary amounts accurately', () => {
    expect(sumMoney([10, 20])).toBe(30);

    expect(
      sumMoney([280000, -140000, -56000]),
    ).toBe(84000);

    expect(sumMoney([])).toBe(0);
  });

  it('rejects unsafe monetary calculations', () => {
    expect(() =>
      sumMoney([Number.MAX_SAFE_INTEGER, 1]),
    ).toThrow();

    expect(() =>
      sumMoney([100, 1.5]),
    ).toThrow();
  });

  it('calculates budget percentages', () => {
    expect(
      calculatePercentage(140000, 280000),
    ).toBe(50);

    expect(
      calculatePercentage(56000, 280000),
    ).toBe(20);

    expect(
      calculatePercentage(42000, 280000),
    ).toBe(15);

    expect(
      calculatePercentage(134200, 280000),
    ).toBeCloseTo(47.92857, 4);
  });

  it('handles zero income', () => {
    expect(
      calculatePercentage(100, 0),
    ).toBe(0);
  });

  it('calculates budget allocations', () => {
    expect(
      calculateAmountFromPercentage(280000, 50),
    ).toBe(140000);

    expect(
      calculateAmountFromPercentage(280000, 20),
    ).toBe(56000);

    expect(
      calculateAmountFromPercentage(280000, 15),
    ).toBe(42000);
  });

  it('calculates daily spending limits', () => {
    expect(
      calculateDailyLimit(43800, 20),
    ).toBe(2190);

    expect(
      calculateDailyLimit(1000, 3),
    ).toBe(333);
  });

  it('prevents negative daily limits', () => {
    expect(
      calculateDailyLimit(-5000, 20),
    ).toBe(0);

    expect(
      calculateDailyLimit(10000, 0),
    ).toBe(0);

    expect(
      calculateDailyLimit(0, 10),
    ).toBe(0);
  });
});

describe('Date utilities', () => {
  it('validates calendar dates', () => {
    expect(() =>
      parseDate('2026-12-07'),
    ).not.toThrow();

    expect(() =>
      parseDate('2026-02-30'),
    ).toThrow();

    expect(() =>
      parseDate('2026-13-01'),
    ).toThrow();

    expect(() =>
      parseDate('invalid'),
    ).toThrow();
  });

  it('extracts the calendar month', () => {
    expect(
      getMonthKey('2026-12-07'),
    ).toBe('2026-12');
  });

  it('calculates month boundaries', () => {
    expect(
      getMonthStart('2026-12'),
    ).toBe('2026-12-01');

    expect(
      getMonthEnd('2026-12'),
    ).toBe('2026-12-31');

    expect(
      getMonthEnd('2026-02'),
    ).toBe('2026-02-28');

    expect(
      getMonthEnd('2028-02'),
    ).toBe('2028-02-29');
  });

  it('handles year transitions', () => {
    expect(
      getNextMonth('2026-12'),
    ).toBe('2027-01');

    expect(
      getPreviousMonth('2027-01'),
    ).toBe('2026-12');
  });

  it('calculates days in a month', () => {
    expect(getDaysInMonth('2026-12')).toBe(31);
    expect(getDaysInMonth('2026-04')).toBe(30);
    expect(getDaysInMonth('2026-02')).toBe(28);
    expect(getDaysInMonth('2028-02')).toBe(29);
  });

  it('includes today in remaining days', () => {
    expect(
      getRemainingDays(
        '2026-12',
        '2026-12-07',
      ),
    ).toBe(25);

    expect(
      getRemainingDays(
        '2026-12',
        '2026-12-31',
      ),
    ).toBe(1);
  });

  it('handles past and future months', () => {
    expect(
      getRemainingDays(
        '2026-11',
        '2026-12-07',
      ),
    ).toBe(0);

    expect(
      getRemainingDays(
        '2027-01',
        '2026-12-07',
      ),
    ).toBe(31);
  });

  it('adds calendar days', () => {
    expect(
      addDays('2026-12-31', 1),
    ).toBe('2027-01-01');

    expect(
      addDays('2026-12-01', -1),
    ).toBe('2026-11-30');
  });

  it('handles short months', () => {
    expect(
      addMonths('2026-01-31', 1),
    ).toBe('2026-02-28');

    expect(
      addMonths('2028-01-31', 1),
    ).toBe('2028-02-29');
  });

  it('preserves preferred payment days', () => {
    expect(
      addMonths('2026-02-28', 1, 31),
    ).toBe('2026-03-31');
  });

  it('calculates recurring payment dates', () => {
    expect(
      getNextPaymentDate(
        '2026-12-07',
        'weekly',
      ),
    ).toBe('2026-12-14');

    expect(
      getNextPaymentDate(
        '2026-12-07',
        'monthly',
      ),
    ).toBe('2027-01-07');

    expect(
      getNextPaymentDate(
        '2026-12-07',
        'quarterly',
      ),
    ).toBe('2027-03-07');

    expect(
      getNextPaymentDate(
        '2026-12-07',
        'yearly',
      ),
    ).toBe('2027-12-07');
  });

  it('identifies overdue payments', () => {
    expect(
      isOverdue('2026-12-06', '2026-12-07'),
    ).toBe(true);

    expect(
      isOverdue('2026-12-07', '2026-12-07'),
    ).toBe(false);

    expect(
      isOverdue('2026-12-08', '2026-12-07'),
    ).toBe(false);
  });

  it('formats dates correctly', () => {
    expect(
      formatDate('2026-12-07'),
    ).toBe('07.12.2026');
  });

  it('checks whether dates belong to a month', () => {
    expect(
      isDateInMonth('2026-12-07', '2026-12'),
    ).toBe(true);

    expect(
      isDateInMonth('2027-01-01', '2026-12'),
    ).toBe(false);
  });
});
