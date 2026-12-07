
import { db } from '../db/database';

import type {
  Category,
  CategoryType,
} from '../db/types';

export interface CreateCategoryInput {
  name: string;
  type: CategoryType;
  parentId?: string;
  color?: string;
  icon?: string;
}

export async function getCategory(
  categoryId: string,
): Promise<Category> {
  const category = await db.categories.get(categoryId);

  if (!category) {
    throw new Error('Category not found');
  }

  return category;
}

export async function getCategories(
  includeArchived = false,
): Promise<Category[]> {
  const categories = await db.categories.toArray();

  return categories
    .filter(
      item => includeArchived || !item.archived,
    )
    .sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
}

export async function getMainCategories(
  includeArchived = false,
): Promise<Category[]> {
  const categories = await getCategories(
    includeArchived,
  );

  return categories.filter(item => !item.parentId);
}

export async function getSubcategories(
  parentId: string,
  includeArchived = false,
): Promise<Category[]> {
  const categories = await getCategories(
    includeArchived,
  );

  return categories.filter(
    item => item.parentId === parentId,
  );
}

async function ensureUniqueName(
  name: string,
  type: CategoryType,
  parentId?: string,
  excludeId?: string,
): Promise<void> {
  const categories = await db.categories.toArray();

  const exists = categories.some(
    item =>
      item.id !== excludeId &&
      item.type === type &&
      item.parentId === parentId &&
      item.name.toLocaleLowerCase('az') ===
        name.toLocaleLowerCase('az'),
  );

  if (exists) {
    throw new Error('Category name already exists');
  }
}

export async function createCategory(
  input: CreateCategoryInput,
): Promise<Category> {
  return db.transaction(
    'rw',
    db.categories,
    async () => {
      const name = input.name.trim();

      if (!name) {
        throw new Error('Category name is required');
      }

      let parent: Category | undefined;

      if (input.parentId) {
        parent = await getCategory(input.parentId);

        if (parent.archived || parent.parentId) {
          throw new Error('Invalid parent category');
        }

        if (parent.type !== input.type) {
          throw new Error('Category type does not match');
        }
      }

      await ensureUniqueName(
        name,
        input.type,
        input.parentId,
      );

      const categories = await db.categories.toArray();

      const siblings = categories.filter(
        item => item.parentId === input.parentId,
      );

      const sortOrder =
        Math.max(
          0,
          ...siblings.map(item => item.sortOrder),
        ) + 1;

      const now = new Date().toISOString();

      const category: Category = {
        id: crypto.randomUUID(),
        name,
        type: input.type,
        parentId: input.parentId,
        color:
          input.color ??
          parent?.color ??
          '#78988A',
        icon:
          input.icon ??
          parent?.icon ??
          'tag',
        sortOrder,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      await db.categories.add(category);

      return category;
    },
  );
}

export async function updateCategory(
  categoryId: string,
  changes: Partial<
    Pick<Category, 'name' | 'color' | 'icon'>
  >,
): Promise<void> {
  await db.transaction(
    'rw',
    db.categories,
    async () => {
      const category = await getCategory(categoryId);

      const name =
        changes.name === undefined
          ? category.name
          : changes.name.trim();

      if (!name) {
        throw new Error('Category name is required');
      }

      await ensureUniqueName(
        name,
        category.type,
        category.parentId,
        category.id,
      );

      await db.categories.update(categoryId, {
        ...changes,
        name,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function moveCategory(
  categoryId: string,
  direction: 'up' | 'down',
): Promise<void> {
  await db.transaction(
    'rw',
    db.categories,
    async () => {
      const category = await getCategory(categoryId);

      if (category.archived) {
        throw new Error('Category is archived');
      }

      const categories = await getCategories();

      const siblings = categories.filter(
        item => item.parentId === category.parentId,
      );

      const index = siblings.findIndex(
        item => item.id === categoryId,
      );

      const targetIndex =
        direction === 'up' ? index - 1 : index + 1;

      if (
        targetIndex < 0 ||
        targetIndex >= siblings.length
      ) {
        return;
      }

      const target = siblings[targetIndex];

      siblings[targetIndex] = category;
      siblings[index] = target;

      const now = new Date().toISOString();

      for (let i = 0; i < siblings.length; i++) {
        await db.categories.update(siblings[i].id, {
          sortOrder: i + 1,
          updatedAt: now,
        });
      }
    },
  );
}

export async function setSafeToSpendCategory(
  categoryId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    db.categories,
    db.settings,
    async () => {
      const category = await getCategory(categoryId);

      if (
        category.archived ||
        category.parentId ||
        category.type !== 'expense'
      ) {
        throw new Error('Invalid Safe to Spend category');
      }

      const settings = await db.settings.get('settings');

      if (!settings) {
        throw new Error('Settings not initialized');
      }

      await db.settings.update('settings', {
        safeToSpendCategoryId: categoryId,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function archiveCategory(
  categoryId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.categories,
      db.settings,
      db.subscriptions,
    ],
    async () => {
      const category = await getCategory(categoryId);

      const settings = await db.settings.get('settings');

      if (
        settings?.safeToSpendCategoryId === categoryId
      ) {
        throw new Error(
          'Select another Safe to Spend category first',
        );
      }

      const children = await getSubcategories(
        categoryId,
        true,
      );

      const ids = new Set([
        categoryId,
        ...children.map(item => item.id),
      ]);

      const subscriptions =
        await db.subscriptions.toArray();

      const hasActiveSubscription =
        subscriptions.some(
          item =>
            item.active &&
            (
              ids.has(item.categoryId) ||
              (
                item.subcategoryId !== undefined &&
                ids.has(item.subcategoryId)
              )
            ),
        );

      if (hasActiveSubscription) {
        throw new Error(
          'Category has active subscriptions',
        );
      }

      const now = new Date().toISOString();

      await db.categories.update(category.id, {
        archived: true,
        updatedAt: now,
      });

      for (const child of children) {
        await db.categories.update(child.id, {
          archived: true,
          updatedAt: now,
        });
      }
    },
  );
}

export async function restoreCategory(
  categoryId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    db.categories,
    async () => {
      const category = await getCategory(categoryId);

      if (category.parentId) {
        const parent = await getCategory(
          category.parentId,
        );

        if (parent.archived) {
          throw new Error(
            'Restore the parent category first',
          );
        }
      }

      await db.categories.update(categoryId, {
        archived: false,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function deleteCategory(
  categoryId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.categories,
      db.transactions,
      db.budgetAllocations,
      db.subscriptions,
      db.settings,
    ],
    async () => {
      await getCategory(categoryId);

      const settings = await db.settings.get('settings');

      if (
        settings?.safeToSpendCategoryId === categoryId
      ) {
        throw new Error(
          'Select another Safe to Spend category first',
        );
      }

      const children = await db.categories
        .where('parentId')
        .equals(categoryId)
        .count();

      const transactions = await db.transactions
        .filter(
          item =>
            item.categoryId === categoryId ||
            item.subcategoryId === categoryId,
        )
        .count();

      const allocations = await db.budgetAllocations
        .where('categoryId')
        .equals(categoryId)
        .count();

      const subscriptions = await db.subscriptions
        .filter(
          item =>
            item.categoryId === categoryId ||
            item.subcategoryId === categoryId,
        )
        .count();

      if (
        children > 0 ||
        transactions > 0 ||
        allocations > 0 ||
        subscriptions > 0
      ) {
        throw new Error(
          'Category has linked records. Archive it instead.',
        );
      }

      await db.categories.delete(categoryId);
    },
  );
}
