
import { db } from './database';
import type { Category, AppSettings } from './types';

export const DEFAULT_BUDGET_TEMPLATE = [
  { categoryId: 'necessities', percentage: 50 },
  { categoryId: 'entertainment', percentage: 20 },
  { categoryId: 'investment', percentage: 15 },
  { categoryId: 'savings', percentage: 15 },
] as const;

export async function initializeDatabase(): Promise<void> {
  await db.transaction(
    'rw',
    db.settings,
    db.categories,
    async () => {
      const existingSettings = await db.settings.get('settings');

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
          color: '#78988A',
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
          color: '#C5A263',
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
          color: '#7895B2',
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
          color: '#478565',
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
          color: '#478565',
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
          color: '#78988A',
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
