
import Dexie, { type Table } from 'dexie';

import type {
  Account,
  Category,
  Transaction,
  MonthlyBudget,
  BudgetAllocation,
  Debt,
  DebtMovement,
  Subscription,
  ScheduledPayment,
  InvestmentValuation,
  MonthClosing,
  AppSettings,
} from './types';

export const APP_VERSION = '1.0.0';
export const SCHEMA_VERSION = 1;

export class MyFinanceDatabase extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<MonthlyBudget, string>;
  budgetAllocations!: Table<BudgetAllocation, string>;
  debts!: Table<Debt, string>;
  debtMovements!: Table<DebtMovement, string>;
  subscriptions!: Table<Subscription, string>;
  scheduledPayments!: Table<ScheduledPayment, string>;
  investmentValuations!: Table<InvestmentValuation, string>;
  monthClosings!: Table<MonthClosing, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('MyFinanceDB');

    this.version(1).stores({
      accounts:
        'id, name, type, createdAt',

      categories:
        'id, name, type, parentId, sortOrder',

      transactions:
        'id, type, accountId, toAccountId, categoryId, subcategoryId, debtId, subscriptionId, scheduledPaymentId, monthClosingId, date, [accountId+date], [categoryId+date]',

      budgets:
        'id, &month, status',

      budgetAllocations:
        'id, budgetId, categoryId, &[budgetId+categoryId]',

      debts:
        'id, direction, personName, status, dueDate',

      debtMovements:
        'id, debtId, accountId, date, [debtId+date]',

      subscriptions:
        'id, name, categoryId, accountId, nextPaymentDate',

      scheduledPayments:
        'id, sourceType, sourceId, &occurrenceKey, dueDate, status, direction',

      investmentValuations:
        'id, accountId, &transactionId, date, [accountId+date]',

      monthClosings:
        'id, budgetId, month, status, closedAt',

      settings:
        'id',
    });
  }
}

export const db = new MyFinanceDatabase();
