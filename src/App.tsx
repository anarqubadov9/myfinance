
import { useState } from 'react';

import {
  AppLayout,
  LoadingState,
} from './components';

import type {
  AppPage,
  MainPage,
} from './components';

import {
  HomePage,
  BudgetPage,
  TransactionsPage,
  AccountsPage,
  MorePage,
  SettingsPage,
  TransactionForm,
  DebtsPage,
  SubscriptionsPage,
  PaymentCalendarPage,
  CategoriesPage,
  InvestmentsPage,
  MonthClosingPage,
  BudgetHistoryPage,
  BackupRestorePage,
} from './pages';

import {
  LanguageProvider,
  useLanguage,
} from './i18n';

import './App.css';

function MyFinance() {
  const { ready } = useLanguage();

  const [page, setPage] =
    useState<AppPage>('home');

  const [transactionOpen, setTransactionOpen] =
    useState(false);

  const [navigationHistory, setNavigationHistory] =
    useState<AppPage[]>([]);

  const mainPages: MainPage[] = [
    'home',
    'budget',
    'transactions',
    'accounts',
    'more',
  ];

  function navigate(nextPage: AppPage) {
    if (nextPage === page) return;

    setNavigationHistory(history => [
      ...history,
      page,
    ]);

    setPage(nextPage);

    window.scrollTo({
      top: 0,
      behavior: 'instant',
    });
  }

  function navigateMain(nextPage: MainPage) {
    setNavigationHistory([]);
    setPage(nextPage);

    window.scrollTo({
      top: 0,
      behavior: 'instant',
    });
  }

  function goBack() {
    const previousPage =
      navigationHistory[
        navigationHistory.length - 1
      ] ?? 'more';

    setNavigationHistory(history =>
      history.slice(0, -1),
    );

    setPage(previousPage);

    window.scrollTo({
      top: 0,
      behavior: 'instant',
    });
  }

  function openTransaction() {
    setTransactionOpen(true);
  }

  function renderPage() {
    switch (page) {
      case 'home':
        return (
          <HomePage
            onNavigate={navigate}
            onNewTransaction={openTransaction}
          />
        );

      case 'budget':
        return <BudgetPage />;

      case 'transactions':
        return (
          <TransactionsPage
            onNewTransaction={openTransaction}
          />
        );

      case 'accounts':
        return (
          <AccountsPage
            onNewTransaction={openTransaction}
          />
        );

      case 'more':
        return (
          <MorePage
            onNavigate={navigate}
          />
        );

      case 'myDebts':
        return (
          <DebtsPage
            key="payable"
            direction="payable"
            onBack={goBack}
          />
        );

      case 'owedToMe':
        return (
          <DebtsPage
            key="receivable"
            direction="receivable"
            onBack={goBack}
          />
        );

      case 'subscriptions':
        return (
          <SubscriptionsPage
            onBack={goBack}
          />
        );

      case 'paymentCalendar':
        return (
          <PaymentCalendarPage
            onBack={goBack}
          />
        );

      case 'categories':
        return (
          <CategoriesPage
            onBack={goBack}
          />
        );

      case 'investments':
        return (
          <InvestmentsPage
            onBack={goBack}
          />
        );

      case 'monthClosing':
        return (
          <MonthClosingPage
            onBack={goBack}
          />
        );

      case 'budgetHistory':
        return (
          <BudgetHistoryPage
            onBack={goBack}
          />
        );

      case 'backupRestore':
        return (
          <BackupRestorePage
            onBack={goBack}
          />
        );

      case 'settings':
        return (
          <SettingsPage
            onBack={goBack}
            onNavigate={navigate}
          />
        );

      default:
        return (
          <HomePage
            onNavigate={navigate}
            onNewTransaction={openTransaction}
          />
        );
    }
  }

  if (!ready) {
    return (
      <div className="mf-startup">
        <LoadingState />
      </div>
    );
  }

  const activeMainPage: MainPage =
    mainPages.includes(page as MainPage)
      ? page as MainPage
      : 'more';

  return (
    <>
      <AppLayout
        currentPage={activeMainPage}
        onNavigate={navigateMain}
      >
        {renderPage()}
      </AppLayout>

      <TransactionForm
        open={transactionOpen}
        onClose={() => {
          setTransactionOpen(false);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <MyFinance />
    </LanguageProvider>
  );
}
