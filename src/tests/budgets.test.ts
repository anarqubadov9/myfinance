
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  createMonthlyBudget,
  getBudget,
  getBudgetSummary,
  updateExpectedIncome,
  setCategoryBudgetAmount,
  setCategoryBudgetPercentage,
  transferBudgetAllocation,
  getSafeToSpend,
  getBudgetHistory,
} from '../services/budgets';

import {
  createCategory,
  getCategory,
  getSubcategories,
  updateCategory,
  archiveCategory,
  restoreCategory,
  deleteCategory,
  setSafeToSpendCategory,
} from '../services/categories';

import {
  createAccount,
  transferBetweenAccounts,
} from '../services/accounts';

import {
  createTransaction,
} from '../services/transactions';

import {
  currentMonth,
  getPreviousMonth,
  getRemainingDays,
} from '../utils/dates';

import {
  toCents,
} from '../utils/money';

async function prepareBudget() {
  const month = currentMonth();

  const budget = await createMonthlyBudget(
    month,
    toCents(2800),
  );

  const account = await createAccount({
    name: 'Sparkasse',
    type: 'bank',
    initialBalance: toCents(2800),
  });

  return {
    month,
    budget,
    account,
  };
}

describe('Monthly budgets', () => {
  it('creates a monthly budget', async () => {
    const { month } = await prepareBudget();

    const budget = await getBudget(month);

    expect(budget?.expectedIncome).toBe(280000);
    expect(budget?.status).toBe('open');
    expect(budget?.carryOver).toBe(0);
  });

  it('creates default budget allocations', async () => {
    const { month } = await prepareBudget();

    const summary = await getBudgetSummary(month);

    const amounts = Object.fromEntries(
      summary.categories.map(item => [
        item.category.id,
        item.allocated,
      ]),
    );

    expect(amounts.necessities).toBe(140000);
    expect(amounts.entertainment).toBe(56000);
    expect(amounts.investment).toBe(42000);
    expect(amounts.savings).toBe(42000);

    expect(summary.totalAllocated).toBe(280000);
    expect(summary.unallocated).toBe(0);
  });

  it('prevents duplicate monthly budgets', async () => {
    const { month } = await prepareBudget();

    await expect(
      createMonthlyBudget(month, 280000),
    ).rejects.toThrow();
  });

  it('rejects negative expected income', async () => {
    await expect(
      createMonthlyBudget(
        currentMonth(),
        -10000,
      ),
    ).rejects.toThrow();
  });

  it('keeps expected and actual income separate', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'income',
      amount: toCents(3000),
      accountId: account.id,
      categoryId: 'salary',
    });

    const summary = await getBudgetSummary(month);

    expect(summary.expectedIncome).toBe(280000);
    expect(summary.actualIncome).toBe(300000);
    expect(summary.totalAllocated).toBe(280000);
  });

  it('updates expected income without changing allocations', async () => {
    const { month } = await prepareBudget();

    await updateExpectedIncome(
      month,
      toCents(3000),
    );

    const summary = await getBudgetSummary(month);

    expect(summary.expectedIncome).toBe(300000);
    expect(summary.totalAllocated).toBe(280000);
    expect(summary.unallocated).toBe(20000);
    expect(summary.underAllocated).toBe(true);
  });

  it('updates an allocation by monetary amount', async () => {
    const { month } = await prepareBudget();

    await setCategoryBudgetAmount(
      month,
      'necessities',
      toCents(1342),
    );

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'necessities',
    );

    expect(category?.allocated).toBe(134200);

    expect(category?.percentage).toBeCloseTo(
      47.92857,
      4,
    );

    expect(summary.unallocated).toBe(5800);
  });

  it('updates an allocation by percentage', async () => {
    const { month } = await prepareBudget();

    await setCategoryBudgetPercentage(
      month,
      'entertainment',
      25,
    );

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'entertainment',
    );

    expect(category?.allocated).toBe(70000);
    expect(category?.percentage).toBe(25);
    expect(summary.overAllocated).toBe(true);
    expect(summary.unallocated).toBe(-14000);
  });

  it('does not automatically change other categories', async () => {
    const { month } = await prepareBudget();

    await setCategoryBudgetAmount(
      month,
      'entertainment',
      toCents(618),
    );

    const summary = await getBudgetSummary(month);

    const amounts = Object.fromEntries(
      summary.categories.map(item => [
        item.category.id,
        item.allocated,
      ]),
    );

    expect(amounts.necessities).toBe(140000);
    expect(amounts.entertainment).toBe(61800);
    expect(amounts.investment).toBe(42000);
    expect(amounts.savings).toBe(42000);
  });

  it('transfers budget between categories', async () => {
    const { month } = await prepareBudget();

    await transferBudgetAllocation(
      month,
      'necessities',
      'entertainment',
      toCents(58),
    );

    const summary = await getBudgetSummary(month);

    const amounts = Object.fromEntries(
      summary.categories.map(item => [
        item.category.id,
        item.allocated,
      ]),
    );

    expect(amounts.necessities).toBe(134200);
    expect(amounts.entertainment).toBe(61800);
    expect(summary.totalAllocated).toBe(280000);
    expect(summary.unallocated).toBe(0);
  });

  it('rejects transfers exceeding the allocation', async () => {
    const { month } = await prepareBudget();

    await expect(
      transferBudgetAllocation(
        month,
        'entertainment',
        'necessities',
        toCents(1000),
      ),
    ).rejects.toThrow();
  });

  it('calculates category spending and remaining budget', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'expense',
      amount: toCents(180),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'entertainment',
    );

    expect(category?.spent).toBe(18000);
    expect(category?.remaining).toBe(38000);
    expect(summary.totalExpenses).toBe(18000);
  });

  it('detects an overspent category', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'expense',
      amount: toCents(600),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'entertainment',
    );

    expect(category?.remaining).toBe(-4000);
    expect(category?.overspent).toBe(true);
  });

  it('counts savings transfers toward the savings budget', async () => {
    const { month, account } =
      await prepareBudget();

    const savings = await createAccount({
      name: 'Savings',
      type: 'savings',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: account.id,
      toAccountId: savings.id,
      amount: toCents(420),
      categoryId: 'savings',
    });

    const summary = await getBudgetSummary(month);

    expect(summary.totalSavings).toBe(42000);
    expect(summary.totalExpenses).toBe(0);
  });

  it('counts investment transfers toward the investment budget', async () => {
    const { month, account } =
      await prepareBudget();

    const investment = await createAccount({
      name: 'Investment',
      type: 'investment',
      initialBalance: 0,
    });

    await transferBetweenAccounts({
      fromAccountId: account.id,
      toAccountId: investment.id,
      amount: toCents(420),
      categoryId: 'investment',
    });

    const summary = await getBudgetSummary(month);

    expect(summary.totalInvestments).toBe(42000);
    expect(summary.totalExpenses).toBe(0);
  });

  it('preserves independent monthly budgets', async () => {
    const { month } = await prepareBudget();

    const previousMonth = getPreviousMonth(month);

    await createMonthlyBudget(
      previousMonth,
      toCents(2500),
    );

    const current = await getBudgetSummary(month);

    const previous = await getBudgetSummary(
      previousMonth,
    );

    expect(current.expectedIncome).toBe(280000);
    expect(previous.expectedIncome).toBe(250000);

    expect(
      await getBudgetHistory(),
    ).toHaveLength(2);
  });

  it('handles very small budget amounts correctly', async () => {
    const month = currentMonth();

    await createMonthlyBudget(month, 3);

    const summary = await getBudgetSummary(month);

    expect(summary.totalAllocated).toBe(3);

    expect(
      summary.categories.every(
        item => item.allocated >= 0,
      ),
    ).toBe(true);
  });
});

describe('Category management', () => {
  it('creates a main category', async () => {
    const category = await createCategory({
      name: 'Education',
      type: 'expense',
    });

    expect(category.name).toBe('Education');
    expect(category.archived).toBe(false);
  });

  it('creates a subcategory', async () => {
    const category = await createCategory({
      name: 'Travel',
      type: 'expense',
      parentId: 'entertainment',
    });

    expect(category.parentId).toBe(
      'entertainment',
    );

    const children = await getSubcategories(
      'entertainment',
    );

    expect(
      children.some(item => item.id === category.id),
    ).toBe(true);
  });

  it('renames a subcategory', async () => {
    const category = await createCategory({
      name: 'Travel',
      type: 'expense',
      parentId: 'entertainment',
    });

    await updateCategory(category.id, {
      name: 'European Travel',
    });

    const updated = await getCategory(
      category.id,
    );

    expect(updated.name).toBe('European Travel');
  });

  it('rejects duplicate category names', async () => {
    await createCategory({
      name: 'Education',
      type: 'expense',
    });

    await expect(
      createCategory({
        name: 'Education',
        type: 'expense',
      }),
    ).rejects.toThrow();
  });

  it('rejects incompatible subcategory types', async () => {
    await expect(
      createCategory({
        name: 'Invalid category',
        type: 'income',
        parentId: 'entertainment',
      }),
    ).rejects.toThrow();
  });

  it('archives and restores categories', async () => {
    const category = await createCategory({
      name: 'Education',
      type: 'expense',
    });

    await archiveCategory(category.id);

    expect(
      (await getCategory(category.id)).archived,
    ).toBe(true);

    await restoreCategory(category.id);

    expect(
      (await getCategory(category.id)).archived,
    ).toBe(false);
  });

  it('deletes an unused category', async () => {
    const category = await createCategory({
      name: 'Temporary',
      type: 'expense',
    });

    await deleteCategory(category.id);

    await expect(
      getCategory(category.id),
    ).rejects.toThrow();
  });

  it('preserves transactions when renaming categories', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'expense',
      amount: toCents(100),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    await updateCategory('entertainment', {
      name: 'Lifestyle',
    });

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'entertainment',
    );

    expect(category?.category.name).toBe('Lifestyle');
    expect(category?.spent).toBe(10000);
  });

  it('includes subcategory spending in the parent budget', async () => {
    const { month, account } =
      await prepareBudget();

    const travel = await createCategory({
      name: 'Travel',
      type: 'expense',
      parentId: 'entertainment',
    });

    await createTransaction({
      type: 'expense',
      amount: toCents(200),
      accountId: account.id,
      categoryId: 'entertainment',
      subcategoryId: travel.id,
    });

    const summary = await getBudgetSummary(month);

    const category = summary.categories.find(
      item => item.category.id === 'entertainment',
    );

    expect(category?.spent).toBe(20000);
    expect(category?.remaining).toBe(36000);
  });

  it('prevents deleting categories with financial history', async () => {
    const { account } = await prepareBudget();

    const category = await createCategory({
      name: 'Education',
      type: 'expense',
    });

    await createTransaction({
      type: 'expense',
      amount: 10000,
      accountId: account.id,
      categoryId: category.id,
    });

    await expect(
      deleteCategory(category.id),
    ).rejects.toThrow();
  });
});

describe('Safe to Spend', () => {
  it('uses only the entertainment budget', async () => {
    const { month } = await prepareBudget();

    const summary = await getSafeToSpend(month);

    expect(summary.allocated).toBe(56000);
    expect(summary.remaining).toBe(56000);
  });

  it('calculates the remaining entertainment budget', async () => {
    const { month, account } =
      await prepareBudget();

    await transferBudgetAllocation(
      month,
      'necessities',
      'entertainment',
      toCents(58),
    );

    await createTransaction({
      type: 'expense',
      amount: toCents(180),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    const summary = await getSafeToSpend(month);

    expect(summary.allocated).toBe(61800);
    expect(summary.spent).toBe(18000);
    expect(summary.remaining).toBe(43800);

    expect(summary.dailyLimit).toBe(
      Math.floor(
        43800 / getRemainingDays(month),
      ),
    );
  });

  it('ignores expenses from other categories', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'expense',
      amount: toCents(500),
      accountId: account.id,
      categoryId: 'necessities',
    });

    const summary = await getSafeToSpend(month);

    expect(summary.spent).toBe(0);
    expect(summary.remaining).toBe(56000);
  });

  it('shows a negative remaining balance when overspent', async () => {
    const { month, account } =
      await prepareBudget();

    await createTransaction({
      type: 'expense',
      amount: toCents(700),
      accountId: account.id,
      categoryId: 'entertainment',
    });

    const summary = await getSafeToSpend(month);

    expect(summary.remaining).toBe(-14000);
    expect(summary.dailyLimit).toBe(0);
    expect(summary.overspent).toBe(true);
  });

  it('preserves the selected category after renaming', async () => {
    const { month } = await prepareBudget();

    await updateCategory('entertainment', {
      name: 'Lifestyle',
    });

    const summary = await getSafeToSpend(month);

    expect(summary.categoryId).toBe(
      'entertainment',
    );

    expect(summary.remaining).toBe(56000);
  });

  it('prevents archiving the selected category', async () => {
    await expect(
      archiveCategory('entertainment'),
    ).rejects.toThrow();
  });

  it('allows selecting a replacement category', async () => {
    const { month } = await prepareBudget();

    const category = await createCategory({
      name: 'Lifestyle',
      type: 'expense',
    });

    await setCategoryBudgetAmount(
      month,
      category.id,
      toCents(300),
    );

    await setSafeToSpendCategory(category.id);

    const summary = await getSafeToSpend(month);

    expect(summary.categoryId).toBe(category.id);
    expect(summary.remaining).toBe(30000);
  });

  it('returns zero when no monthly budget exists', async () => {
    const summary = await getSafeToSpend(
      currentMonth(),
    );

    expect(summary.remaining).toBe(0);
    expect(summary.dailyLimit).toBe(0);
  });
});
