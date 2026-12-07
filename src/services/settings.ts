
import {
  db,
  APP_VERSION,
  SCHEMA_VERSION,
} from '../db/database';

import type {
  AppSettings,
  Language,
} from '../db/types';

import {
  initializeDatabase,
} from '../db/initialize';

export interface StorageInformation {
  supported: boolean;
  persistent: boolean;
  usedBytes: number | null;
  quotaBytes: number | null;
  usagePercentage: number | null;
}

export interface ApplicationInformation {
  name: string;
  version: string;
  schemaVersion: number;
  currency: 'EUR';
  theme: 'light';
  storageType: 'IndexedDB';
}

export async function getSettings():
  Promise<AppSettings> {
  let settings = await db.settings.get(
    'settings',
  );

  if (!settings) {
    await initializeDatabase();

    settings = await db.settings.get(
      'settings',
    );
  }

  if (!settings) {
    throw new Error(
      'Application settings not found',
    );
  }

  return settings;
}

export async function getLanguage():
  Promise<Language> {
  const settings = await getSettings();

  return settings.language;
}

export async function setLanguage(
  language: Language,
): Promise<void> {
  if (
    language !== 'az' &&
    language !== 'en'
  ) {
    throw new Error('Unsupported language');
  }

  await getSettings();

  await db.settings.update('settings', {
    language,
    updatedAt: new Date().toISOString(),
  });
}

export async function getSafeToSpendCategory():
  Promise<string | undefined> {
  const settings = await getSettings();

  return settings.safeToSpendCategoryId;
}

export function getApplicationInformation():
  ApplicationInformation {
  return {
    name: 'MyFinance',
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    currency: 'EUR',
    theme: 'light',
    storageType: 'IndexedDB',
  };
}

export async function getStorageInformation():
  Promise<StorageInformation> {
  const result: StorageInformation = {
    supported: false,
    persistent: false,
    usedBytes: null,
    quotaBytes: null,
    usagePercentage: null,
  };

  if (
    typeof navigator === 'undefined' ||
    !navigator.storage
  ) {
    return result;
  }

  result.supported = true;

  if (navigator.storage.persisted) {
    try {
      result.persistent =
        await navigator.storage.persisted();
    } catch {
      result.persistent = false;
    }
  }

  if (navigator.storage.estimate) {
    try {
      const estimate =
        await navigator.storage.estimate();

      result.usedBytes =
        estimate.usage ?? null;

      result.quotaBytes =
        estimate.quota ?? null;

      if (
        result.usedBytes !== null &&
        result.quotaBytes !== null &&
        result.quotaBytes > 0
      ) {
        result.usagePercentage =
          (
            result.usedBytes /
            result.quotaBytes
          ) * 100;
      }
    } catch {
      result.usedBytes = null;
      result.quotaBytes = null;
      result.usagePercentage = null;
    }
  }

  return result;
}

export async function requestPersistentStorage():
  Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    !navigator.storage.persist
  ) {
    return false;
  }

  try {
    if (
      navigator.storage.persisted &&
      await navigator.storage.persisted()
    ) {
      return true;
    }

    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function formatStorageSize(
  bytes: number | null,
): string {
  if (
    bytes === null ||
    !Number.isFinite(bytes) ||
    bytes < 0
  ) {
    return '—';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 ** 2) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  if (bytes < 1024 ** 3) {
    return `${(
      bytes / 1024 ** 2
    ).toFixed(2)} MB`;
  }

  return `${(
    bytes / 1024 ** 3
  ).toFixed(2)} GB`;
}

export async function getDatabaseStatistics():
  Promise<{
    accounts: number;
    categories: number;
    transactions: number;
    budgets: number;
    budgetAllocations: number;
    debts: number;
    debtMovements: number;
    subscriptions: number;
    scheduledPayments: number;
    investmentValuations: number;
    monthClosings: number;
    totalRecords: number;
  }> {
  return db.transaction(
    'r',
    [
      db.accounts,
      db.categories,
      db.transactions,
      db.budgets,
      db.budgetAllocations,
      db.debts,
      db.debtMovements,
      db.subscriptions,
      db.scheduledPayments,
      db.investmentValuations,
      db.monthClosings,
    ],
    async () => {
      const statistics = {
        accounts:
          await db.accounts.count(),

        categories:
          await db.categories.count(),

        transactions:
          await db.transactions.count(),

        budgets:
          await db.budgets.count(),

        budgetAllocations:
          await db.budgetAllocations.count(),

        debts:
          await db.debts.count(),

        debtMovements:
          await db.debtMovements.count(),

        subscriptions:
          await db.subscriptions.count(),

        scheduledPayments:
          await db.scheduledPayments.count(),

        investmentValuations:
          await db.investmentValuations.count(),

        monthClosings:
          await db.monthClosings.count(),
      };

      const totalRecords = Object
        .values(statistics)
        .reduce(
          (total, count) => total + count,
          0,
        );

      return {
        ...statistics,
        totalRecords,
      };
    },
  );
}
