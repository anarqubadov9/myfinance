import { db } from './database';
import type { Category, AppSettings } from './types';

export const DEFAULT_BUDGET_TEMPLATE = [
  { categoryId: 'necessities', percentage: 50 },
  { categoryId: 'entertainment', percentage: 20 },
  { categoryId: 'investment', percentage: 15 },
  { categoryId: 'savings', percentage: 15 },
] as const;

export const DEFAULT_CATEGORY_COLORS = {
  necessities: '#3B82F6',
  entertainment: '#F59E0B',
  investment: '#8B5CF6',
  savings: '#16A34A',
  salary: '#059669',
  'other-income': '#0891B2',
} as const;

export async function initializeDatabase(): Promise<void> {
  await db.transaction(
    'rw',
    db.settings,
    db.categories,
    async () => {
      const existingSettings =
        await db.settings.get('settings');

      if (existingSettings) {
        return;
      }

      const now = new Date().toISOString();

      const settings: AppSettings = {
        id: 'settings',
        language: 'az',
        currency: 'EUR',
        theme: 'light',
        safeToSpendCategoryId: 'entertainment',
        createdAt: now,
        updatedAt: now,
      };

      const categories: Category[] = [
        {
          id: 'necessities',
          name: 'Ehtiyaclar',
          type: 'expense',
          color: DEFAULT_CATEGORY_COLORS.necessities,
          icon: 'house',
          sortOrder: 1,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'entertainment',
          name: 'Əyləncə',
          type: 'expense',
          color: DEFAULT_CATEGORY_COLORS.entertainment,
          icon: 'coffee',
          sortOrder: 2,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'investment',
          name: 'İnvestisiya',
          type: 'investment',
          color: DEFAULT_CATEGORY_COLORS.investment,
          icon: 'chart-no-axes-combined',
          sortOrder: 3,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'savings',
          name: 'Yığım',
          type: 'savings',
          color: DEFAULT_CATEGORY_COLORS.savings,
          icon: 'piggy-bank',
          sortOrder: 4,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'salary',
          name: 'Maaş',
          type: 'income',
          color: DEFAULT_CATEGORY_COLORS.salary,
          icon: 'wallet',
          sortOrder: 5,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'other-income',
          name: 'Digər gəlirlər',
          type: 'income',
          color: DEFAULT_CATEGORY_COLORS['other-income'],
          icon: 'circle-plus',
          sortOrder: 6,
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
      ];

      await db.categories.bulkAdd(categories);
      await db.settings.add(settings);
    },
  );
}