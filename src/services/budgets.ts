import { db } from '../db/database';

import type {
  Money,
  MonthlyBudget,
  BudgetAllocation,
  Category,
} from '../db/types';

import {
  isValidMoney,
  isPositiveMoney,
  sumMoney,
  calculatePercentage,
  calculateAmountFromPercentage,
  calculateDailyLimit,
} from '../utils/money';

import {
  currentMonth,
  getMonthStart,
  getNextMonth,
  getRemainingDays,
} from '../utils/dates';

import {
  DEFAULT_BUDGET_TEMPLATE,
} from '../db/initialize';

import { getTransactions } from './transactions';

export interface BudgetCategorySummary {
  category: Category;
  allocated: Money;
  percentage: number;
  spent: Money;
  remaining: Money;
  usagePercentage: number;
  overspent: boolean;
}

export interface BudgetSummary {
  budget: MonthlyBudget;
  expectedIncome: Money;
  actualIncome: Money;
  carryOver: Money;
  availableBudget: Money;
  totalAllocated: Money;
  unallocated: Money;
  totalExpenses: Money;
  totalSavings: Money;
  totalInvestments: Money;
  remainingBudget: Money;
  allocationPercentage: number;
  overAllocated: boolean;
  underAllocated: boolean;
  categories: BudgetCategorySummary[];
}

export async function getBudget(
  month: string = currentMonth(),
): Promise<MonthlyBudget | undefined> {
  getMonthStart(month);

  return db.budgets
    .where('month')
    .equals(month)
    .first();
}

export async function requireBudget(
  month: string,
): Promise<MonthlyBudget> {
  const budget = await getBudget(month);

  if (!budget) {
    throw new Error('Budget not found');
  }

  return budget;
}

export async function createMonthlyBudget(
  month: string,
  expectedIncome: Money,
): Promise<MonthlyBudget> {
  getMonthStart(month);

  if (
    !isValidMoney(expectedIncome) ||
    expectedIncome < 0
  ) {
    throw new Error('Invalid expected income');
  }

  return db.transaction(
    'rw',
    [
      db.budgets,
      db.budgetAllocations,
      db.categories,
    ],
    async () => {
      const existing = await getBudget(month);

      if (existing) {
        throw new Error('Budget already exists');
      }

      const now = new Date().toISOString();

      const budget: MonthlyBudget = {
        id: crypto.randomUUID(),
        month,
        expectedIncome,
        carryOver: 0,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };

      await db.budgets.add(budget);

      const categories = await db.categories
        .toArray();

      const activeCategories = categories.filter(
        item =>
          !item.archived &&
          !item.parentId &&
          item.type !== 'income',
      );

      const allocations: BudgetAllocation[] = [];

      for (const category of activeCategories) {
        const template = DEFAULT_BUDGET_TEMPLATE.find(
          item => item.categoryId === category.id,
        );

        const amount = template
          ? calculateAmountFromPercentage(
              expectedIncome,
              template.percentage,
            )
          : 0;

        allocations.push({
          id: crypto.randomUUID(),
          budgetId: budget.id,
          categoryId: category.id,
          amount,
          updatedAt: now,
        });
      }

      const completeTemplate =
        DEFAULT_BUDGET_TEMPLATE.every(item =>
          allocations.some(
            allocation =>
              allocation.categoryId === item.categoryId,
          ),
        );

      if (completeTemplate && allocations.length > 0) {
        const difference = sumMoney([
          expectedIncome,
          -sumMoney(
            allocations.map(item => item.amount),
          ),
        ]);

        const lastAllocation = allocations.find(
          item => item.categoryId === 'savings',
        );

        if (lastAllocation) {
          lastAllocation.amount += difference;
        }
      }

      await db.budgetAllocations.bulkAdd(
        allocations,
      );

      return budget;
    },
  );
}

export async function updateExpectedIncome(
  month: string,
  expectedIncome: Money,
): Promise<void> {
  if (
    !isValidMoney(expectedIncome) ||
    expectedIncome < 0
  ) {
    throw new Error('Invalid expected income');
  }

  await db.transaction(
    'rw',
    db.budgets,
    async () => {
      const budget = await requireBudget(month);

      if (budget.status === 'closed') {
        throw new Error('Month is closed');
      }

      await db.budgets.update(budget.id, {
        expectedIncome,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function getBudgetAllocations(
  budgetId: string,
): Promise<BudgetAllocation[]> {
  return db.budgetAllocations
    .where('budgetId')
    .equals(budgetId)
    .toArray();
}

async function validateBudgetCategory(
  categoryId: string,
): Promise<Category> {
  const category = await db.categories.get(
    categoryId,
  );

  if (
    !category ||
    category.archived ||
    category.parentId ||
    category.type === 'income'
  ) {
    throw new Error('Invalid budget category');
  }

  return category;
}

async function writeAllocation(
  budgetId: string,
  categoryId: string,
  amount: Money,
): Promise<void> {
  if (!isValidMoney(amount) || amount < 0) {
    throw new Error('Invalid allocation amount');
  }

  const existing = await db.budgetAllocations
    .where('[budgetId+categoryId]')
    .equals([budgetId, categoryId])
    .first();

  await db.budgetAllocations.put({
    id: existing?.id ?? crypto.randomUUID(),
    budgetId,
    categoryId,
    amount,
    updatedAt: new Date().toISOString(),
  });
}

export async function setCategoryBudgetAmount(
  month: string,
  categoryId: string,
  amount: Money,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.budgets,
      db.categories,
      db.budgetAllocations,
    ],
    async () => {
      const budget = await requireBudget(month);

      if (budget.status === 'closed') {
        throw new Error('Month is closed');
      }

      await validateBudgetCategory(categoryId);

      await writeAllocation(
        budget.id,
        categoryId,
        amount,
      );
    },
  );
}

export async function setCategoryBudgetPercentage(
  month: string,
  categoryId: string,
  percentage: number,
): Promise<void> {
  if (
    !Number.isFinite(percentage) ||
    percentage < 0
  ) {
    throw new Error('Invalid percentage');
  }

  await db.transaction(
    'rw',
    [
      db.budgets,
      db.categories,
      db.budgetAllocations,
    ],
    async () => {
      const budget = await requireBudget(month);

      if (budget.status === 'closed') {
        throw new Error('Month is closed');
      }

      await validateBudgetCategory(categoryId);

      const availableBudget = sumMoney([
        budget.expectedIncome,
        budget.carryOver,
      ]);

      if (availableBudget <= 0) {
        throw new Error('No available budget');
      }

      const amount = calculateAmountFromPercentage(
        availableBudget,
        percentage,
      );

      await writeAllocation(
        budget.id,
        categoryId,
        amount,
      );
    },
  );
}

export async function transferBudgetAllocation(
  month: string,
  fromCategoryId: string,
  toCategoryId: string,
  amount: Money,
): Promise<void> {
  if (fromCategoryId === toCategoryId) {
    throw new Error('Categories must be different');
  }

  if (!isPositiveMoney(amount)) {
    throw new Error('Invalid transfer amount');
  }

  await db.transaction(
    'rw',
    [
      db.budgets,
      db.categories,
      db.budgetAllocations,
    ],
    async () => {
      const budget = await requireBudget(month);

      if (budget.status === 'closed') {
        throw new Error('Month is closed');
      }

      await validateBudgetCategory(fromCategoryId);
      await validateBudgetCategory(toCategoryId);

      const allocations = await getBudgetAllocations(
        budget.id,
      );

      const fromAmount =
        allocations.find(
          item => item.categoryId === fromCategoryId,
        )?.amount ?? 0;

      const toAmount =
        allocations.find(
          item => item.categoryId === toCategoryId,
        )?.amount ?? 0;

      if (amount > fromAmount) {
        throw new Error(
          'Insufficient budget allocation',
        );
      }

      await writeAllocation(
        budget.id,
        fromCategoryId,
        fromAmount - amount,
      );

      await writeAllocation(
        budget.id,
        toCategoryId,
        sumMoney([toAmount, amount]),
      );
    },
  );
}

export async function getBudgetSummary(
  month: string = currentMonth(),
): Promise<BudgetSummary> {
  return db.transaction(
    'r',
    [
      db.budgets,
      db.budgetAllocations,
      db.categories,
      db.transactions,
    ],
    async () => {
      const budget = await requireBudget(month);

      const allocations = await getBudgetAllocations(
        budget.id,
      );

      const transactions = await getTransactions({
        month,
      });

      const allCategories = await db.categories
        .toArray();

      const availableBudget = sumMoney([
        budget.expectedIncome,
        budget.carryOver,
      ]);

      const actualIncome = sumMoney(
        transactions
          .filter(item => item.type === 'income')
          .map(item => item.amount),
      );

      const totalExpenses = sumMoney(
        transactions
          .filter(item => item.type === 'expense')
          .map(item => item.amount),
      );

      const categories: BudgetCategorySummary[] = [];

      for (const category of allCategories) {
        if (
          category.parentId ||
          category.type === 'income'
        ) {
          continue;
        }

        const allocation = allocations.find(
          item => item.categoryId === category.id,
        );

        const allocated = allocation?.amount ?? 0;

        const spent = sumMoney(
          transactions
            .filter(item => {
              if (item.categoryId !== category.id) {
                return false;
              }

              if (item.monthClosingId) {
                return false;
              }

              if (category.type === 'expense') {
                return item.type === 'expense';
              }

              return item.type === 'transfer';
            })
            .map(item => item.amount),
        );

        if (
          category.archived &&
          !allocation &&
          spent === 0
        ) {
          continue;
        }

        const remaining = sumMoney([
          allocated,
          -spent,
        ]);

        categories.push({
          category,
          allocated,
          percentage: calculatePercentage(
            allocated,
            availableBudget,
          ),
          spent,
          remaining,
          usagePercentage: calculatePercentage(
            spent,
            allocated,
          ),
          overspent: remaining < 0,
        });
      }

      categories.sort(
        (a, b) =>
          a.category.sortOrder -
          b.category.sortOrder,
      );

      const totalAllocated = sumMoney(
        allocations.map(item => item.amount),
      );

      const totalSavings = sumMoney(
        categories
          .filter(
            item => item.category.type === 'savings',
          )
          .map(item => item.spent),
      );

      const totalInvestments = sumMoney(
        categories
          .filter(
            item =>
              item.category.type === 'investment',
          )
          .map(item => item.spent),
      );

      const unallocated = sumMoney([
        availableBudget,
        -totalAllocated,
      ]);

      const remainingBudget = sumMoney([
        availableBudget,
        -totalExpenses,
        -totalSavings,
        -totalInvestments,
      ]);

      return {
        budget,
        expectedIncome: budget.expectedIncome,
        actualIncome,
        carryOver: budget.carryOver,
        availableBudget,
        totalAllocated,
        unallocated,
        totalExpenses,
        totalSavings,
        totalInvestments,
        remainingBudget,
        allocationPercentage: calculatePercentage(
          totalAllocated,
          availableBudget,
        ),
        overAllocated: unallocated < 0,
        underAllocated: unallocated > 0,
        categories,
      };
    },
  );
}

export async function getOptionalBudgetSummary(
  month: string = currentMonth(),
): Promise<BudgetSummary | null> {
  return db.transaction(
    'r',
    [
      db.budgets,
      db.budgetAllocations,
      db.categories,
      db.transactions,
    ],
    async () => {
      const budget = await getBudget(month);

      return budget
        ? await getBudgetSummary(month)
        : null;
    },
  );
}

export interface SafeToSpendSummary {
  categoryId?: string;
  allocated: Money;
  spent: Money;
  remaining: Money;
  remainingDays: number;
  dailyLimit: Money;
  overspent: boolean;
}

export async function getSafeToSpend(
  month: string = currentMonth(),
): Promise<SafeToSpendSummary> {
  return db.transaction(
    'r',
    [
      db.settings,
      db.budgets,
      db.budgetAllocations,
      db.categories,
      db.transactions,
    ],
    async () => {
      const settings = await db.settings.get(
        'settings',
      );

      const budget = await getBudget(month);

      const remainingDays =
        budget?.status === 'closed'
          ? 0
          : getRemainingDays(month);

      const empty: SafeToSpendSummary = {
        categoryId: settings?.safeToSpendCategoryId,
        allocated: 0,
        spent: 0,
        remaining: 0,
        remainingDays,
        dailyLimit: 0,
        overspent: false,
      };

      if (!budget || !settings?.safeToSpendCategoryId) {
        return empty;
      }

      const summary = await getBudgetSummary(month);

      const category = summary.categories.find(
        item =>
          item.category.id ===
          settings.safeToSpendCategoryId,
      );

      if (!category) {
        return empty;
      }

      return {
        categoryId: category.category.id,
        allocated: category.allocated,
        spent: category.spent,
        remaining: category.remaining,
        remainingDays,
        dailyLimit: calculateDailyLimit(
          category.remaining,
          remainingDays,
        ),
        overspent: category.remaining < 0,
      };
    },
  );
}

export async function getBudgetHistory(
  year?: number,
): Promise<MonthlyBudget[]> {
  const budgets = await db.budgets.toArray();

  return budgets
    .filter(
      item =>
        year === undefined ||
        item.month.startsWith(`${year}-`),
    )
    .sort(
      (a, b) => b.month.localeCompare(a.month),
    );
}

export function getFollowingBudgetMonth(
  month: string,
): string {
  return getNextMonth(month);
}