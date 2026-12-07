
import type { ReactNode } from 'react';

import {
  House,
  ChartPie,
  ArrowLeftRight,
  Wallet,
  Ellipsis,
  ArrowLeft,
} from 'lucide-react';

import { useLanguage } from '../i18n';

import { IconButton } from './IconButton';

export type MainPage =
  | 'home'
  | 'budget'
  | 'transactions'
  | 'accounts'
  | 'more';

export type AppPage =
  | MainPage
  | 'myDebts'
  | 'owedToMe'
  | 'subscriptions'
  | 'paymentCalendar'
  | 'categories'
  | 'investments'
  | 'monthClosing'
  | 'budgetHistory'
  | 'backupRestore'
  | 'settings';

const navigationItems = [
  {
    page: 'home',
    icon: House,
  },
  {
    page: 'budget',
    icon: ChartPie,
  },
  {
    page: 'transactions',
    icon: ArrowLeftRight,
  },
  {
    page: 'accounts',
    icon: Wallet,
  },
  {
    page: 'more',
    icon: Ellipsis,
  },
] as const;

interface BottomNavigationProps {
  currentPage: AppPage;
  onNavigate: (page: MainPage) => void;
}

export function BottomNavigation({
  currentPage,
  onNavigate,
}: BottomNavigationProps) {
  const { t } = useLanguage();

  const activePage = navigationItems.some(
    item => item.page === currentPage,
  )
    ? currentPage
    : 'more';

  return (
    <nav
      className="mf-bottom-navigation"
      aria-label="MyFinance"
    >
      <div className="mf-navigation-inner">
        {navigationItems.map(item => {
          const Icon = item.icon;

          const active =
            activePage === item.page;

          return (
            <button
              key={item.page}
              type="button"
              aria-current={
                active ? 'page' : undefined
              }
              className={[
                'mf-nav-item',
                active
                  ? 'mf-nav-item--active'
                  : '',
              ].filter(Boolean).join(' ')}
              onClick={() => {
                onNavigate(item.page);
              }}
            >
              <span className="mf-nav-icon">
                <Icon
                  size={23}
                  strokeWidth={
                    active ? 2.3 : 1.8
                  }
                />
              </span>

              <span className="mf-nav-label">
                {t(item.page)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  onBack?: () => void;
}

export function PageHeader({
  title,
  subtitle,
  action,
  onBack,
}: PageHeaderProps) {
  const { t } = useLanguage();

  return (
    <header className="mf-page-header">
      <div className="mf-page-heading">
        {onBack && (
          <IconButton
            label={t('back')}
            icon={<ArrowLeft size={22} />}
            onClick={onBack}
          />
        )}

        <div>
          <h1>{title}</h1>

          {subtitle && (
            <p>{subtitle}</p>
          )}
        </div>
      </div>

      {action && (
        <div className="mf-page-action">
          {action}
        </div>
      )}
    </header>
  );
}

interface AppLayoutProps {
  children: ReactNode;
  currentPage: AppPage;
  onNavigate: (page: MainPage) => void;
}

export function AppLayout({
  children,
  currentPage,
  onNavigate,
}: AppLayoutProps) {
  return (
    <div className="mf-app-layout">
      <main className="mf-main-content">
        {children}
      </main>

      <BottomNavigation
        currentPage={currentPage}
        onNavigate={onNavigate}
      />
    </div>
  );
}
