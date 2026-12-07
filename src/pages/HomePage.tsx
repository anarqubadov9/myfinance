
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Wallet,
  Plus,
  ArrowRight,
  CalendarDays,
  ArrowDownLeft,
  ArrowUpRight,
  ChartPie,
} from 'lucide-react';

import {
  Card,
  Button,
  MoneyDisplay,
  ProgressBar,
  AppIcon,
  LoadingState,
  EmptyState,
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
  getBudget,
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

  const tr = (az: string, en: string) =>
    language === 'az' ? az : en;

  const [payments, setPayments] = useState<
    Awaited<ReturnType<typeof getUpcomingPayments>>
  >([]);

  const [paymentsLoading, setPaymentsLoading] =
    useState(true);

  const [paymentsError, setPaymentsError] =
    useState('');

  const data = useLiveQuery(
    async () => {
      const netWorth = await getNetWorth();

      const existingBudget =
        await getBudget(month);

      if (!existingBudget) {
        return {
          netWorth,
          budget: null,
          safeToSpend: null,
        };
      }

      const [budget, safeToSpend] =
        await Promise.all([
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

  useEffect(() => {
    let cancelled = false;

    async function loadPayments() {
      try {
        const result =
          await getUpcomingPayments(3);

        if (!cancelled) {
          setPayments(result);
          setPaymentsError('');
        }
      } catch (reason) {
        if (!cancelled) {
          setPaymentsError(
            reason instanceof Error
              ? reason.message
              : 'Payment loading error',
          );
        }
      } finally {
        if (!cancelled) {
          setPaymentsLoading(false);
        }
      }
    }

    void loadPayments();

    return () => {
      cancelled = true;
    };
  }, [data]);

  if (!data) {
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
        <div className="mf-row">
          <div className="mf-home-logo">
            <Wallet size={24} />
          </div>

          <div className="mf-grow">
            <h1>MyFinance</h1>

            <p className="mf-muted-label">
              {formatMonthYear(month, language)}
            </p>
          </div>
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
            <div className="mf-row-between">
              <span>
                {t('accountAssets')}
              </span>

              <MoneyDisplay
                amount={netWorth.totalAccountAssets}
                size="small"
              />
            </div>

            <div className="mf-row-between">
              <span>
                {t('receivables')}
              </span>

              <MoneyDisplay
                amount={netWorth.totalReceivables}
                size="small"
              />
            </div>

            <div className="mf-row-between">
              <span>
                {t('liabilities')}
              </span>

              <MoneyDisplay
                amount={netWorth.totalLiabilities}
                size="small"
              />
            </div>
          </div>

          <Button
            fullWidth
            variant="secondary"
            onClick={() => {
              onNavigate('accounts');
            }}
          >
            {t('accounts')}
            <ArrowRight size={17} />
          </Button>
        </div>
      </Card>

      {budget && safeToSpend ? (
        <Card variant="soft">
          <div className="mf-stack">
            <span className="mf-hero-label">
              {t('safeToSpend')}
            </span>

            <MoneyDisplay
              amount={safeToSpend.remaining}
              size="hero"
              tone={
                safeToSpend.remaining < 0
                  ? 'negative'
                  : 'positive'
              }
            />

            <p className="mf-muted-label">
              {tr(
                'Əyləncə büdcəsindən xərcləyə biləcəyin məbləğ',
                'Amount available from your entertainment budget',
              )}
            </p>

            <ProgressBar
              value={safeToSpend.spent}
              max={safeToSpend.allocated}
              color={
                safeToSpend.overspent
                  ? '#B65C5C'
                  : '#478565'
              }
            />

            <div className="mf-safe-details">
              <div className="mf-row-between">
                <span>{t('dailyLimit')}</span>

                <MoneyDisplay
                  amount={safeToSpend.dailyLimit}
                  tone="positive"
                />
              </div>

              <div className="mf-row-between">
                <span>{t('remainingDays')}</span>

                <strong>
                  {safeToSpend.remainingDays}
                </strong>
              </div>
            </div>

            {safeToSpend.overspent && (
              <Alert type="warning">
                {tr(
                  'Əyləncə büdcəsinin limitini keçmisən.',
                  'You have exceeded your entertainment budget.',
                )}
              </Alert>
            )}
          </div>
        </Card>
      ) : (
        <Card variant="soft">
          <div className="mf-stack">
            <span className="mf-hero-label">
              {t('safeToSpend')}
            </span>

            <MoneyDisplay
              amount={0}
              size="hero"
            />

            <p className="mf-muted-label">
              {tr(
                'Gündəlik xərcləmə limitini görmək üçün aylıq büdcəni yarat.',
                'Create your monthly budget to see your daily spending limit.',
              )}
            </p>

            <Button
              fullWidth
              onClick={() => {
                onNavigate('budget');
              }}
            >
              {t('createBudget')}
            </Button>
          </div>
        </Card>
      )}

      <Card>
        <div className="mf-stack">
          <div className="mf-row-between">
            <h2 className="mf-section-title">
              {t('monthlyBudget')}
            </h2>

            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                onNavigate('budget');
              }}
            >
              {t('viewAll')}
              <ArrowRight size={16} />
            </Button>
          </div>

          {!budget ? (
            <EmptyState
              icon={<ChartPie size={28} />}
              title={t('noBudget')}
              description={tr(
                'Bu ay üçün hələ büdcə yaradılmayıb.',
                'No budget has been created for this month.',
              )}
              actionLabel={t('createBudget')}
              onAction={() => {
                onNavigate('budget');
              }}
            />
          ) : (
            <>
              <div className="mf-row-between">
                <span>
                  {t('expectedIncome')}
                </span>

                <MoneyDisplay
                  amount={budget.expectedIncome}
                />
              </div>

              <div className="mf-row-between">
                <span>
                  {t('actualIncome')}
                </span>

                <MoneyDisplay
                  amount={budget.actualIncome}
                  tone="positive"
                />
              </div>

              <hr className="mf-divider" />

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
                          tone="auto"
                        />

                        <p className="mf-muted-label">
                          {t('remaining')}
                        </p>
                      </div>
                    </div>

                    <ProgressBar
                      value={item.spent}
                      max={item.allocated}
                      color={
                        item.overspent
                          ? '#B65C5C'
                          : item.category.color
                      }
                    />

                    <div className="mf-row-between">
                      <span className="mf-muted-label">
                        {t('spent')}
                      </span>

                      <MoneyDisplay
                        amount={item.spent}
                        size="small"
                      />
                    </div>

                    <div className="mf-row-between">
                      <span className="mf-muted-label">
                        {t('allocated')}
                      </span>

                      <MoneyDisplay
                        amount={item.allocated}
                        size="small"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {budget.overAllocated && (
                <Alert type="warning">
                  {tr(
                    'Büdcə bölgüsü mövcud məbləği keçir.',
                    'Budget allocations exceed the available amount.',
                  )}
                </Alert>
              )}

              {budget.underAllocated && (
                <Alert type="info">
                  {tr(
                    'Büdcədə bölüşdürülməmiş məbləğ var.',
                    'There is an unallocated amount in your budget.',
                  )}
                </Alert>
              )}
            </>
          )}
        </div>
      </Card>

      <Card>
        <div className="mf-stack">
          <div className="mf-row-between">
            <h2 className="mf-section-title">
              {t('upcomingPayments')}
            </h2>

            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                onNavigate('paymentCalendar');
              }}
            >
              {t('viewAll')}
              <ArrowRight size={16} />
            </Button>
          </div>

          {paymentsLoading ? (
            <LoadingState />
          ) : paymentsError ? (
            <Alert type="error">
              {paymentsError}
            </Alert>
          ) : payments.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={26} />}
              title={t('noPayments')}
            />
          ) : (
            payments.map(payment => (
              <div
                key={payment.id}
                className="mf-payment-row"
              >
                <div className="mf-payment-icon">
                  {payment.direction === 'incoming'
                    ? <ArrowDownLeft size={20} />
                    : <ArrowUpRight size={20} />}
                </div>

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
            ))
          )}
        </div>
      </Card>

      <Button
        fullWidth
        size="large"
        icon={<Plus size={22} />}
        onClick={onNewTransaction}
      >
        {t('newTransaction')}
      </Button>
    </>
  );
}
