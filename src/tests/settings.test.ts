
import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  getSettings,
  getLanguage,
  setLanguage,
  getSafeToSpendCategory,
  getApplicationInformation,
  getStorageInformation,
  requestPersistentStorage,
  formatStorageSize,
  getDatabaseStatistics,
} from '../services/settings';

import {
  createAccount,
} from '../services/accounts';

import {
  createTransaction,
} from '../services/transactions';

import {
  createCategory,
  setSafeToSpendCategory,
} from '../services/categories';

import {
  APP_VERSION,
  SCHEMA_VERSION,
  db,
} from '../db/database';

import type {
  Language,
} from '../db/types';

describe('Application settings', () => {
  it('initializes default application settings', async () => {
    const settings = await getSettings();

    expect(settings.language).toBe('az');
    expect(settings.currency).toBe('EUR');
    expect(settings.theme).toBe('light');

    expect(
      settings.safeToSpendCategoryId,
    ).toBe('entertainment');
  });

  it('uses Azerbaijani as the default language', async () => {
    expect(
      await getLanguage(),
    ).toBe('az');
  });

  it('changes the language to English', async () => {
    await setLanguage('en');

    expect(
      await getLanguage(),
    ).toBe('en');
  });

  it('changes the language back to Azerbaijani', async () => {
    await setLanguage('en');
    await setLanguage('az');

    expect(
      await getLanguage(),
    ).toBe('az');
  });

  it('rejects unsupported languages', async () => {
    await expect(
      setLanguage('fr' as Language),
    ).rejects.toThrow();

    expect(
      await getLanguage(),
    ).toBe('az');
  });

  it('persists language preferences', async () => {
    await setLanguage('en');

    const stored = await db.settings.get(
      'settings',
    );

    expect(stored?.language).toBe('en');
  });

  it('preserves currency and theme when changing language', async () => {
    await setLanguage('en');

    const settings = await getSettings();

    expect(settings.currency).toBe('EUR');
    expect(settings.theme).toBe('light');
  });

  it('returns the selected Safe to Spend category', async () => {
    expect(
      await getSafeToSpendCategory(),
    ).toBe('entertainment');
  });

  it('persists replacement Safe to Spend categories', async () => {
    const category = await createCategory({
      name: 'Lifestyle',
      type: 'expense',
    });

    await setSafeToSpendCategory(
      category.id,
    );

    expect(
      await getSafeToSpendCategory(),
    ).toBe(category.id);
  });

  it('returns application version information', () => {
    const information =
      getApplicationInformation();

    expect(information.name).toBe('MyFinance');
    expect(information.version).toBe(APP_VERSION);

    expect(
      information.schemaVersion,
    ).toBe(SCHEMA_VERSION);

    expect(information.currency).toBe('EUR');
    expect(information.theme).toBe('light');
    expect(information.storageType).toBe('IndexedDB');
  });
});

describe('Storage information', () => {
  it('handles unavailable browser storage APIs', async () => {
    const information =
      await getStorageInformation();

    expect(information.supported).toBe(false);
    expect(information.persistent).toBe(false);
    expect(information.usedBytes).toBeNull();
    expect(information.quotaBytes).toBeNull();
  });

  it('handles unsupported persistent storage requests', async () => {
    expect(
      await requestPersistentStorage(),
    ).toBe(false);
  });

  it('formats byte values', () => {
    expect(formatStorageSize(512)).toBe('512 B');

    expect(
      formatStorageSize(1024),
    ).toBe('1.00 KB');

    expect(
      formatStorageSize(1024 ** 2),
    ).toBe('1.00 MB');

    expect(
      formatStorageSize(1024 ** 3),
    ).toBe('1.00 GB');
  });

  it('handles invalid storage values', () => {
    expect(formatStorageSize(null)).toBe('—');
    expect(formatStorageSize(-1)).toBe('—');
    expect(formatStorageSize(Infinity)).toBe('—');
  });
});

describe('Database statistics', () => {
  it('counts initial database records', async () => {
    const statistics =
      await getDatabaseStatistics();

    expect(statistics.accounts).toBe(0);
    expect(statistics.transactions).toBe(0);
    expect(statistics.categories).toBe(6);
    expect(statistics.totalRecords).toBe(6);
  });

  it('updates database record counts', async () => {
    const account = await createAccount({
      name: 'Sparkasse',
      type: 'bank',
      initialBalance: 280000,
    });

    await createTransaction({
      type: 'expense',
      amount: 10000,
      accountId: account.id,
      categoryId: 'necessities',
    });

    const statistics =
      await getDatabaseStatistics();

    expect(statistics.accounts).toBe(1);
    expect(statistics.transactions).toBe(1);
    expect(statistics.totalRecords).toBe(8);
  });
});
