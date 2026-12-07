
import { db } from '../db/database';

import type {
  Money,
  AccountType,
} from '../db/types';

import { sumMoney } from '../utils/money';

import {
  getAccountsWithBalances,
} from './accounts';

import {
  getTotalPayableDebt,
  getTotalReceivableDebt,
} from './debts';

export interface AssetBreakdown {
  bank: Money;
  cash: Money;
  savings: Money;
  investment: Money;
}

export interface NetWorthSummary {
  assets: AssetBreakdown;
  totalAccountAssets: Money;
  totalReceivables: Money;
  totalLiabilities: Money;
  totalAssets: Money;
  netWorth: Money;
  liquidAssets: Money;
  activeAccountCount: number;
  calculatedAt: string;
}

export async function getNetWorth():
  Promise<NetWorthSummary> {
  return db.transaction(
    'r',
    [
      db.accounts,
      db.transactions,
      db.debts,
      db.debtMovements,
    ],
    async () => {
      const accounts =
        await getAccountsWithBalances(true);

      const getTotalByType = (
        type: AccountType,
      ): Money => {
        return sumMoney(
          accounts
            .filter(
              account => account.type === type,
            )
            .map(account => account.balance),
        );
      };

      const assets: AssetBreakdown = {
        bank: getTotalByType('bank'),
        cash: getTotalByType('cash'),
        savings: getTotalByType('savings'),
        investment: getTotalByType('investment'),
      };

      const totalAccountAssets = sumMoney([
        assets.bank,
        assets.cash,
        assets.savings,
        assets.investment,
      ]);

      const totalReceivables =
        await getTotalReceivableDebt();

      const totalLiabilities =
        await getTotalPayableDebt();

      const totalAssets = sumMoney([
        totalAccountAssets,
        totalReceivables,
      ]);

      const netWorth = sumMoney([
        totalAssets,
        -totalLiabilities,
      ]);

      const liquidAssets = sumMoney([
        assets.bank,
        assets.cash,
      ]);

      return {
        assets,
        totalAccountAssets,
        totalReceivables,
        totalLiabilities,
        totalAssets,
        netWorth,
        liquidAssets,
        activeAccountCount: accounts.filter(
          account => !account.archived,
        ).length,
        calculatedAt: new Date().toISOString(),
      };
    },
  );
}

export async function getNetWorthAmount():
  Promise<Money> {
  const summary = await getNetWorth();

  return summary.netWorth;
}
