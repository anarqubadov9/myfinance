
import {
  db,
  APP_VERSION,
  SCHEMA_VERSION,
} from '../db/database';

import type {
  BackupData,
} from '../db/types';

import { today } from '../utils/dates';

const dataKeys = [
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'budgetAllocations',
  'debts',
  'debtMovements',
  'subscriptions',
  'scheduledPayments',
  'investmentValuations',
  'monthClosings',
  'settings',
] as const;

export interface BackupSummary {
  exportedAt: string;
  appVersion: string;
  schemaVersion: number;
  accounts: number;
  categories: number;
  transactions: number;
  budgets: number;
  debts: number;
  subscriptions: number;
  monthClosings: number;
}

export async function createBackup():
  Promise<BackupData> {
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
      db.settings,
    ],
    async () => {
      const exportedAt = new Date().toISOString();

      const settings = await db.settings.toArray();

      return {
        schemaVersion: SCHEMA_VERSION,
        appVersion: APP_VERSION,
        exportedAt,

        accounts: await db.accounts.toArray(),

        categories: await db.categories.toArray(),

        transactions:
          await db.transactions.toArray(),

        budgets: await db.budgets.toArray(),

        budgetAllocations:
          await db.budgetAllocations.toArray(),

        debts: await db.debts.toArray(),

        debtMovements:
          await db.debtMovements.toArray(),

        subscriptions:
          await db.subscriptions.toArray(),

        scheduledPayments:
          await db.scheduledPayments.toArray(),

        investmentValuations:
          await db.investmentValuations.toArray(),

        monthClosings:
          await db.monthClosings.toArray(),

        settings: settings.map(item => ({
          ...item,
          lastBackupAt: exportedAt,
        })),
      };
    },
  );
}

export function serializeBackup(
  backup: BackupData,
): string {
  return JSON.stringify(backup, null, 2);
}

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function validateRecords(
  records: unknown[],
  tableName: string,
): void {
  const ids = new Set<string>();

  for (const record of records) {
    if (
      !isObject(record) ||
      typeof record.id !== 'string' ||
      !record.id.trim()
    ) {
      throw new Error(
        `Invalid record in ${tableName}`,
      );
    }

    if (ids.has(record.id)) {
      throw new Error(
        `Duplicate record in ${tableName}`,
      );
    }

    ids.add(record.id);
  }
}

function validateMoney(
  amount: unknown,
  field: string,
  allowNegative = false,
): void {
  if (
    typeof amount !== 'number' ||
    !Number.isSafeInteger(amount) ||
    (!allowNegative && amount < 0)
  ) {
    throw new Error(
      `Invalid monetary value: ${field}`,
    );
  }
}

function validateReferences(
  backup: BackupData,
): void {
  const accountIds = new Set(
    backup.accounts.map(item => item.id),
  );

  const categoryIds = new Set(
    backup.categories.map(item => item.id),
  );

  const transactionIds = new Set(
    backup.transactions.map(item => item.id),
  );

  const budgetIds = new Set(
    backup.budgets.map(item => item.id),
  );

  const debtIds = new Set(
    backup.debts.map(item => item.id),
  );

  const subscriptionIds = new Set(
    backup.subscriptions.map(item => item.id),
  );

  const paymentIds = new Set(
    backup.scheduledPayments.map(item => item.id),
  );

  const closingIds = new Set(
    backup.monthClosings.map(item => item.id),
  );

  function requireReference(
    ids: Set<string>,
    id: string | undefined,
    field: string,
  ): void {
    if (
      typeof id !== 'string' ||
      !ids.has(id)
    ) {
      throw new Error(
        `Missing reference: ${field}`,
      );
    }
  }

  for (const account of backup.accounts) {
    validateMoney(
      account.initialBalance,
      'account.initialBalance',
      true,
    );
  }

  for (const category of backup.categories) {
    if (category.parentId) {
      requireReference(
        categoryIds,
        category.parentId,
        'category.parentId',
      );

      const parent = backup.categories.find(
        item => item.id === category.parentId,
      );

      if (
        parent?.parentId ||
        parent?.type !== category.type
      ) {
        throw new Error(
          'Invalid category hierarchy',
        );
      }
    }
  }

  for (const transaction of backup.transactions) {
    validateMoney(
      transaction.amount,
      'transaction.amount',
      transaction.type === 'adjustment' ||
        transaction.type === 'investment_valuation',
    );

    requireReference(
      accountIds,
      transaction.accountId,
      'transaction.accountId',
    );

    if (transaction.type === 'transfer') {
      requireReference(
        accountIds,
        transaction.toAccountId,
        'transaction.toAccountId',
      );

      if (
        transaction.accountId ===
        transaction.toAccountId
      ) {
        throw new Error(
          'Invalid account transfer',
        );
      }
    }

    if (transaction.categoryId) {
      requireReference(
        categoryIds,
        transaction.categoryId,
        'transaction.categoryId',
      );
    }

    if (transaction.subcategoryId) {
      requireReference(
        categoryIds,
        transaction.subcategoryId,
        'transaction.subcategoryId',
      );
    }

    if (transaction.debtId) {
      requireReference(
        debtIds,
        transaction.debtId,
        'transaction.debtId',
      );
    }

    if (transaction.subscriptionId) {
      requireReference(
        subscriptionIds,
        transaction.subscriptionId,
        'transaction.subscriptionId',
      );
    }

    if (transaction.scheduledPaymentId) {
      requireReference(
        paymentIds,
        transaction.scheduledPaymentId,
        'transaction.scheduledPaymentId',
      );
    }

    if (transaction.monthClosingId) {
      requireReference(
        closingIds,
        transaction.monthClosingId,
        'transaction.monthClosingId',
      );
    }
  }

  for (const budget of backup.budgets) {
    validateMoney(
      budget.expectedIncome,
      'budget.expectedIncome',
    );

    validateMoney(
      budget.carryOver,
      'budget.carryOver',
    );
  }

  for (const allocation of backup.budgetAllocations) {
    requireReference(
      budgetIds,
      allocation.budgetId,
      'allocation.budgetId',
    );

    requireReference(
      categoryIds,
      allocation.categoryId,
      'allocation.categoryId',
    );

    validateMoney(
      allocation.amount,
      'allocation.amount',
    );
  }

  for (const debt of backup.debts) {
    validateMoney(
      debt.originalAmount,
      'debt.originalAmount',
    );

    validateMoney(
      debt.openingOutstanding,
      'debt.openingOutstanding',
    );

    if (
      debt.openingOutstanding >
      debt.originalAmount
    ) {
      throw new Error(
        'Invalid opening debt amount',
      );
    }

    if (debt.installmentAmount !== undefined) {
      validateMoney(
        debt.installmentAmount,
        'debt.installmentAmount',
      );
    }
  }

  for (const movement of backup.debtMovements) {
    requireReference(
      debtIds,
      movement.debtId,
      'movement.debtId',
    );

    requireReference(
      accountIds,
      movement.accountId,
      'movement.accountId',
    );

    validateMoney(
      movement.principalAmount,
      'movement.principalAmount',
    );

    validateMoney(
      movement.interestAmount,
      'movement.interestAmount',
    );

    if (!Array.isArray(movement.transactionIds)) {
      throw new Error(
        'Invalid debt movement transactions',
      );
    }

    for (const id of movement.transactionIds) {
      requireReference(
        transactionIds,
        id,
        'movement.transactionIds',
      );
    }
  }

  for (const subscription of backup.subscriptions) {
    requireReference(
      accountIds,
      subscription.accountId,
      'subscription.accountId',
    );

    requireReference(
      categoryIds,
      subscription.categoryId,
      'subscription.categoryId',
    );

    if (subscription.subcategoryId) {
      requireReference(
        categoryIds,
        subscription.subcategoryId,
        'subscription.subcategoryId',
      );
    }

    validateMoney(
      subscription.amount,
      'subscription.amount',
    );
  }

  for (const payment of backup.scheduledPayments) {
    if (payment.sourceType === 'subscription') {
      requireReference(
        subscriptionIds,
        payment.sourceId,
        'payment.sourceId',
      );
    } else if (payment.sourceType === 'debt') {
      requireReference(
        debtIds,
        payment.sourceId,
        'payment.sourceId',
      );
    } else {
      throw new Error(
        'Invalid payment source type',
      );
    }

    validateMoney(
      payment.amount,
      'payment.amount',
    );

    if (!Array.isArray(payment.transactionIds)) {
      throw new Error(
        'Invalid scheduled payment transactions',
      );
    }

    for (const id of payment.transactionIds) {
      requireReference(
        transactionIds,
        id,
        'payment.transactionIds',
      );
    }
  }

  for (const valuation of backup.investmentValuations) {
    requireReference(
      accountIds,
      valuation.accountId,
      'valuation.accountId',
    );

    requireReference(
      transactionIds,
      valuation.transactionId,
      'valuation.transactionId',
    );

    validateMoney(
      valuation.marketValue,
      'valuation.marketValue',
    );
  }

  for (const closing of backup.monthClosings) {
    requireReference(
      budgetIds,
      closing.budgetId,
      'closing.budgetId',
    );

    validateMoney(
      closing.remainingAmount,
      'closing.remainingAmount',
      true,
    );

    validateMoney(
      closing.savingsAllocation,
      'closing.savingsAllocation',
    );

    validateMoney(
      closing.investmentAllocation,
      'closing.investmentAllocation',
    );

    validateMoney(
      closing.carryOverAllocation,
      'closing.carryOverAllocation',
    );

    if (!Array.isArray(closing.transactionIds)) {
      throw new Error(
        'Invalid month closing transactions',
      );
    }

    if (closing.status === 'closed') {
      for (const id of closing.transactionIds) {
        requireReference(
          transactionIds,
          id,
          'closing.transactionIds',
        );
      }
    }
  }

  if (
    backup.settings.length !== 1 ||
    backup.settings[0].id !== 'settings'
  ) {
    throw new Error('Invalid application settings');
  }

  const settings = backup.settings[0];

  if (
    settings.currency !== 'EUR' ||
    settings.theme !== 'light' ||
    (
      settings.language !== 'az' &&
      settings.language !== 'en'
    )
  ) {
    throw new Error(
      'Unsupported application settings',
    );
  }

  if (settings.safeToSpendCategoryId) {
    requireReference(
      categoryIds,
      settings.safeToSpendCategoryId,
      'settings.safeToSpendCategoryId',
    );
  }
}

export function validateBackup(
  value: unknown,
): BackupData {
  if (!isObject(value)) {
    throw new Error('Invalid backup format');
  }

  if (value.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      'Unsupported backup schema version',
    );
  }

  if (
    typeof value.appVersion !== 'string' ||
    typeof value.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(value.exportedAt))
  ) {
    throw new Error(
      'Invalid backup information',
    );
  }

  for (const key of dataKeys) {
    const records = value[key];

    if (!Array.isArray(records)) {
      throw new Error(
        `Missing backup table: ${key}`,
      );
    }

    validateRecords(records, key);
  }

  const backup = value as unknown as BackupData;

  validateReferences(backup);

  return backup;
}

export function parseBackup(
  content: string,
): BackupData {
  let parsed: unknown;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Invalid JSON backup file');
  }

  return validateBackup(parsed);
}

export async function readBackupFile(
  file: File,
): Promise<BackupData> {
  if (file.size === 0) {
    throw new Error('Backup file is empty');
  }

  const content = await file.text();

  return parseBackup(content);
}

export function getBackupSummary(
  backup: BackupData,
): BackupSummary {
  return {
    exportedAt: backup.exportedAt,
    appVersion: backup.appVersion,
    schemaVersion: backup.schemaVersion,
    accounts: backup.accounts.length,
    categories: backup.categories.length,
    transactions: backup.transactions.length,
    budgets: backup.budgets.length,
    debts: backup.debts.length,
    subscriptions: backup.subscriptions.length,
    monthClosings: backup.monthClosings.length,
  };
}

export async function downloadBackup():
  Promise<string> {
  const backup = await createBackup();

  const content = serializeBackup(backup);

  const blob = new Blob(
    [content],
    {
      type: 'application/json',
    },
  );

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-');

  const filename =
    `MyFinance-Backup-${today()}-${timestamp}.json`;

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();

  link.remove();

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    10000,
  );

  return filename;
}

export async function confirmBackupSaved():
  Promise<void> {
  const now = new Date().toISOString();

  await db.settings.update('settings', {
    lastBackupAt: now,
    updatedAt: now,
  });
}

export async function restoreBackup(
  backupData: unknown,
  confirmed: boolean,
): Promise<void> {
  if (!confirmed) {
    throw new Error(
      'Backup restoration requires confirmation',
    );
  }

  const backup = validateBackup(backupData);

  await db.transaction(
    'rw',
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
      db.settings,
    ],
    async () => {
      await db.transactions.clear();
      await db.debtMovements.clear();
      await db.scheduledPayments.clear();
      await db.investmentValuations.clear();
      await db.monthClosings.clear();
      await db.budgetAllocations.clear();
      await db.subscriptions.clear();
      await db.debts.clear();
      await db.budgets.clear();
      await db.categories.clear();
      await db.accounts.clear();
      await db.settings.clear();

      await db.accounts.bulkAdd(
        backup.accounts,
      );

      await db.categories.bulkAdd(
        backup.categories,
      );

      await db.budgets.bulkAdd(
        backup.budgets,
      );

      await db.budgetAllocations.bulkAdd(
        backup.budgetAllocations,
      );

      await db.debts.bulkAdd(
        backup.debts,
      );

      await db.subscriptions.bulkAdd(
        backup.subscriptions,
      );

      await db.transactions.bulkAdd(
        backup.transactions,
      );

      await db.debtMovements.bulkAdd(
        backup.debtMovements,
      );

      await db.scheduledPayments.bulkAdd(
        backup.scheduledPayments,
      );

      await db.investmentValuations.bulkAdd(
        backup.investmentValuations,
      );

      await db.monthClosings.bulkAdd(
        backup.monthClosings,
      );

      await db.settings.bulkAdd(
        backup.settings,
      );
    },
  );
}

export async function getLastBackupDate():
  Promise<string | undefined> {
  const settings = await db.settings.get(
    'settings',
  );

  return settings?.lastBackupAt;
}
