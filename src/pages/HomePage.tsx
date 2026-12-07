
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  Wallet,
  CalendarDays,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
} from 'lucide-react';

import {
  Button,
  Card,
  CardHeader,
  MoneyDisplay,
  ProgressBar,
  EmptyState,
  LoadingState,
  AppIcon,
  Alert,
} from '../components';

import type { AppPage } from '../components';

import {
  useLanguage,
  getCategoryName,
  formatMonthYear,
} from '../i18n';

import { getNetWorth } from '../services/networth';

import {
  getBudgetSummary,
  getSafeToSpend,
} from '../services/budgets';

import {
  getUpcomingPayments,
} from '../services/payments';

import {
  currentMonth,
  formatDate,
} from '../utils/dates';

import {
  formatPercentage,
} from '../utils/money';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onNewTransaction: () => void;
}

export function HomePage({
  onNavigate,
  onNewTransaction,
}: HomePageProps) {
  const { t, language } = useLanguage();

  const month = currentMonth();

  const data = useLiveQuery(
    async () => {
      const [
        netWorth,
        budget,
        safeToSpend,
      ] = await Promise.all([
        getNetWorth(),
        getBudgetSummary(month),
        getSafeToSpend(month),
      ]);

      return {
        netWorth,
        budget,
        safeToSpend,
      };
    },
    [month],
  );

  const payments = useLiveQuery(
    () => getUpcomingPayments(3),
    [],
  );

  if (!data || !payments) {
    return <LoadingState />;
  }

  const {
    netWorth,
    budget,
    safeToSpend,
  } = data;

  return (
    <>
      <header className="mf-home-header">
        <div>
          <h1>MyFinance</h1>

          <p>
            {formatMonthYear(month, language)}
          </p>
        </div>

        <div className="mf-home-logo">
          <Wallet size={24} />
        </div>
      </header>

      <Card
        variant="highlight"
        padding="large"
      >
        <div className="mf-net-worth">
          <span className="mf-hero-label">
            {t('netWorth')}
          </span>

          <MoneyDisplay
            amount={netWorth.netWorth}
            size="hero"
          />

          <div className="mf-net-worth-breakdown">
            <div>
              <span>{t('accountAssets')}</span>

              <MoneyDisplay
                amount={netWorth.totalAccountAssets}
                size="small"
              />
            </div>

            <div>
              <span>{t('receivables')}</span>

              <MoneyDisplay
                amount={netWorth.totalReceivables}
                size="small"
              />
            </div>

            <div>
              <span>{t('liabilities')}</span>

              <MoneyDisplay
                amount={netWorth.totalLiabilities}
                size="small"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t('safeToSpend')}
          action={
            <AppIcon
              name="coffee"
              color="#478565"
              boxed
            />
          }
        />

        {budget ? (
          <div className="mf-stack">
            <MoneyDisplay
              amount={safeToSpend.remaining}
              size="hero"
              tone={
                safeToSpend.overspent
                  ? 'negative'
                  : 'positive'
              }
            />

            <ProgressBar
              value={safeToSpend.spent}
              max={safeToSpend.allocated}
              label={t('spent')}
            />

            <div className="mf-safe-details">
              <div>
                <span>{t('dailyLimit')}</span>

                <MoneyDisplay
                  amount={safeToSpend.dailyLimit}
                  size="large"
                />
              </div>

              <div>
                <span>{t('remainingDays')}</span>

                <strong>
                  {safeToSpend.remainingDays}
                </strong>
              </div>
            </div>

            {safeToSpend.overspent && (
              <Alert type="warning">
                {t('overspent')}
              </Alert>
            )}
          </div>
        ) : (
          <EmptyState
            title={t('noBudget')}
            actionLabel={t('createBudget')}
            onAction={() => onNavigate('budget')}
          />
        )}
      </Card>

      <Card>
        <CardHeader
          title={t('monthlyBudget')}
          action={
            <Button
              variant="ghost"
              size="small"
              onClick={() => onNavigate('budget')}
            >
              {t('details')}
              <ChevronRight size={16} />
            </Button>
          }
        />

        {budget ? (
          <div className="mf-home-budget-list">
            {budget.categories.map(item => (
              <div
                key={item.category.id}
                className="mf-home-budget-item"
              >
                <div className="mf-row">
                  <AppIcon
                    name={item.category.icon}
                    color={item.category.color}
                    boxed
                  />

                  <div className="mf-grow">
                    <strong>
                      {getCategoryName(
                        item.category,
                        language,
                      )}
                    </strong>

                    <p className="mf-muted-label">
                      {formatPercentage(
                        item.percentage,
                      )}
                    </p>
                  </div>

                  <div className="mf-align-right">
                    <MoneyDisplay
                      amount={item.remaining}
                      tone={
                        item.overspent
                          ? 'negative'
                          : 'default'
                      }
                    />

                    <p className="mf-muted-label">
                      {t('remaining')}
                    </p>
                  </div>
                </div>

                <ProgressBar
                  value={item.spent}
                  max={item.allocated}
                  color={item.category.color}
                  label={getCategoryName(
                    item.category,
                    language,
                  )}
                />

                <div className="mf-row-between">
                  <span className="mf-muted-label">
                    {t('spent')}:{' '}

                    <MoneyDisplay
                      amount={item.spent}
                      size="small"
                    />
                  </span>

                  <span className="mf-muted-label">
                    {t('allocated')}:{' '}

                    <MoneyDisplay
                      amount={item.allocated}
                      size="small"
                    />
                  </span>
                </div>
              </div>
            ))}

            {budget.overAllocated && (
              <Alert type="error">
                {t('overAllocated')}
              </Alert>
            )}

            {budget.underAllocated && (
              <Alert type="warning">
                {t('underAllocated')}
              </Alert>
            )}
          </div>
        ) : (
          <EmptyState
            title={t('noBudget')}
          />
        )}
      </Card>

      <Card>
        <CardHeader
          title={t('upcomingPayments')}
          action={
            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                onNavigate('paymentCalendar');
              }}
            >
              <CalendarDays size={18} />
            </Button>
          }
        />

        {payments.length === 0 ? (
          <EmptyState
            title={t('noPayments')}
            icon={<CalendarDays size={28} />}
          />
        ) : (
          <div className="mf-stack">
            {payments.map(payment => (
              <div
                key={payment.id}
                className="mf-payment-row"
              >
                <span
                  className={[
                    'mf-payment-icon',
                    payment.direction === 'incoming'
                      ? 'mf-payment-icon--incoming'
                      : 'mf-payment-icon--outgoing',
                  ].join(' ')}
                >
                  {payment.direction === 'incoming'
                    ? <ArrowDownLeft size={20} />
                    : <ArrowUpRight size={20} />}
                </span>

                <div className="mf-grow">
                  <strong>{payment.title}</strong>

                  <p className="mf-muted-label">
                    {formatDate(payment.dueDate)}
                  </p>
                </div>

                <MoneyDisplay
                  amount={payment.remainingAmount}
                  tone={
                    payment.direction === 'incoming'
                      ? 'positive'
                      : 'negative'
                  }
                />
              </div>
            ))}

            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                onNavigate('paymentCalendar');
              }}
            >
              {t('viewAll')}
            </Button>
          </div>
        )}
      </Card>

      <Button
        size="large"
        fullWidth
        icon={<Plus size={22} />}
        onClick={onNewTransaction}
      >
        {t('newTransaction')}
      </Button>
    </>
  );
}
