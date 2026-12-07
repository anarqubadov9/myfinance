
import {
  HandCoins,
  ArrowDownLeft,
  Repeat,
  CalendarDays,
  Tags,
  TrendingUp,
  CalendarCheck,
  History,
  DatabaseBackup,
  Settings,
  ChevronRight,
} from 'lucide-react';

import {
  Card,
  PageHeader,
} from '../components';

import type { AppPage } from '../components';

import { useLanguage } from '../i18n';

interface MorePageProps {
  onNavigate: (page: AppPage) => void;
}

const menuGroups = [
  [
    {
      page: 'myDebts',
      icon: HandCoins,
      color: '#B65C5C',
    },
    {
      page: 'owedToMe',
      icon: ArrowDownLeft,
      color: '#478565',
    },
    {
      page: 'subscriptions',
      icon: Repeat,
      color: '#7895B2',
    },
    {
      page: 'paymentCalendar',
      icon: CalendarDays,
      color: '#C5A263',
    },
  ],
  [
    {
      page: 'categories',
      icon: Tags,
      color: '#78988A',
    },
    {
      page: 'investments',
      icon: TrendingUp,
      color: '#478565',
    },
    {
      page: 'monthClosing',
      icon: CalendarCheck,
      color: '#C5A263',
    },
    {
      page: 'budgetHistory',
      icon: History,
      color: '#7895B2',
    },
  ],
  [
    {
      page: 'backupRestore',
      icon: DatabaseBackup,
      color: '#78988A',
    },
    {
      page: 'settings',
      icon: Settings,
      color: '#64736C',
    },
  ],
] as const;

export function MorePage({
  onNavigate,
}: MorePageProps) {
  const { t } = useLanguage();

  return (
    <>
      <PageHeader title={t('more')} />

      {menuGroups.map((group, index) => (
        <Card
          key={index}
          padding="none"
        >
          <div className="mf-menu-group">
            {group.map(item => {
              const Icon = item.icon;

              return (
                <button
                  key={item.page}
                  type="button"
                  className="mf-menu-item"
                  onClick={() => {
                    onNavigate(item.page);
                  }}
                >
                  <span
                    className="mf-menu-icon"
                    style={{
                      color: item.color,
                      backgroundColor:
                        `${item.color}20`,
                    }}
                  >
                    <Icon size={22} />
                  </span>

                  <span className="mf-menu-label">
                    {t(item.page)}
                  </span>

                  <ChevronRight
                    size={19}
                    color="#64736C"
                  />
                </button>
              );
            })}
          </div>
        </Card>
      ))}

      <div className="mf-app-footer">
        <strong>MyFinance</strong>

        <span>Version 1.0.0</span>
      </div>
    </>
  );
}
