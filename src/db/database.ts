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

const DATABASE_VERSION = 2;

const CATEGORY_COLOR_MIGRATION = [
  {
    id: 'necessities',
    oldColor: '#78988A',
    newColor: '#3B82F6',
  },
  {
    id: 'entertainment',
    oldColor: '#C5A263',
    newColor: '#F59E0B',
  },
  {
    id: 'investment',
    oldColor: '#7895B2',
    newColor: '#8B5CF6',
  },
  {
    id: 'savings',
    oldColor: '#478565',
    newColor: '#16A34A',
  },
  {
    id: 'salary',
    oldColor: '#478565',
    newColor: '#059669',
  },
  {
    id: 'other-income',
    oldColor: '#78988A',
    newColor: '#0891B2',
  },
] as const;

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

    this.version(DATABASE_VERSION)
      .stores({})
      .upgrade(async transaction => {
        const categories =
          transaction.table<Category, string>(
            'categories',
          );

        const now = new Date().toISOString();

        for (const item of CATEGORY_COLOR_MIGRATION) {
          const category = await categories.get(
            item.id,
          );

          if (!category) {
            continue;
          }

          if (
            category.color.toUpperCase() !==
            item.oldColor.toUpperCase()
          ) {
            continue;
          }

          await categories.update(category.id, {
            color: item.newColor,
            updatedAt: now,
          });
        }
      });
  }
}

export const db = new MyFinanceDatabase();