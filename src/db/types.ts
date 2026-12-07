
export type ID = string;
export type Money = number;
export type Language = 'az' | 'en';
export type Currency = 'EUR';

export type AccountType =
  | 'bank'
  | 'cash'
  | 'savings'
  | 'investment';

export interface Account {
  id: ID;
  name: string;
  type: AccountType;
  initialBalance: Money;
  color: string;
  icon: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CategoryType =
  | 'income'
  | 'expense'
  | 'savings'
  | 'investment';

export interface Category {
  id: ID;
  name: string;
  type: CategoryType;
  parentId?: ID;
  color: string;
  icon: string;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'adjustment'
  | 'debt_received'
  | 'debt_given'
  | 'debt_repayment'
  | 'debt_collection'
  | 'investment_valuation';

export interface Transaction {
  id: ID;
  type: TransactionType;
  amount: Money;
  accountId: ID;
  toAccountId?: ID;
  categoryId?: ID;
  subcategoryId?: ID;
  debtId?: ID;
  subscriptionId?: ID;
  scheduledPaymentId?: ID;
  monthClosingId?: ID;
  date: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyBudget {
  id: ID;
  month: string;
  expectedIncome: Money;
  carryOver: Money;
  status: 'open' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface BudgetAllocation {
  id: ID;
  budgetId: ID;
  categoryId: ID;
  amount: Money;
  updatedAt: string;
}

export type DebtDirection =
  | 'payable'
  | 'receivable';

export interface Debt {
  id: ID;
  direction: DebtDirection;
  personName: string;
  originalAmount: Money;
  openingOutstanding: Money;
  interestRate?: number;
  dueDate?: string;
  installmentAmount?: Money;
  installmentFrequency?: Recurrence;
  status: 'active' | 'settled';
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtMovement {
  id: ID;
  debtId: ID;
  type: 'increase' | 'payment';
  principalAmount: Money;
  interestAmount: Money;
  accountId: ID;
  transactionIds: ID[];
  date: string;
  note?: string;
  createdAt: string;
}

export type Recurrence =
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';


export interface Subscription {
  id: ID;
  name: string;
  amount: Money;
  categoryId: ID;
  subcategoryId?: ID;
  accountId: ID;
  frequency: Recurrence;
  nextPaymentDate: string;
  preferredPaymentDay?: number;
  active: boolean;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledPayment {
  id: ID;
  sourceType: 'subscription' | 'debt';
  sourceId: ID;
  occurrenceKey: string;
  title: string;
  direction: 'incoming' | 'outgoing';
  amount: Money;
  dueDate: string;
  status: 'pending' | 'partial' | 'paid' | 'cancelled';
  transactionIds: ID[];
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestmentValuation {
  id: ID;
  accountId: ID;
  marketValue: Money;
  transactionId: ID;
  date: string;
  note?: string;
  createdAt: string;
}

export interface MonthClosing {
  id: ID;
  budgetId: ID;
  month: string;
  actualIncome: Money;
  totalExpenses: Money;
  totalSavings: Money;
  totalInvestments: Money;
  remainingAmount: Money;
  savingsAllocation: Money;
  investmentAllocation: Money;
  carryOverAllocation: Money;
  transactionIds: ID[];
  status: 'closed' | 'reopened';
  closedAt: string;
  reopenedAt?: string;
}

export interface AppSettings {
  id: 'settings';
  language: Language;
  currency: Currency;
  theme: 'light';
  safeToSpendCategoryId?: ID;
  lastBackupAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupData {
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  budgetAllocations: BudgetAllocation[];
  debts: Debt[];
  debtMovements: DebtMovement[];
  subscriptions: Subscription[];
  scheduledPayments: ScheduledPayment[];
  investmentValuations: InvestmentValuation[];
  monthClosings: MonthClosing[];
  settings: AppSettings[];
}
