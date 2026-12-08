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
  Settings,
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
  IconButton,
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

  const safeCategory =
    budget?.categories.find(
      item =>
        item.category.id ===
        safeToSpend?.categoryId,
    );

  const safeCategoryName = safeCategory
    ? getCategoryName(
        safeCategory.category,
        language,
      )
    : t('entertainment');

  return (
    <>
      {/* HOME HEADER */}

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

        <IconButton
          icon={<Settings size={22} />}
          label={t('settings')}
          onClick={() => {
            onNavigate('settings');
          }}
        />
      </header>

      {/* NET WORTH */}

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
            tone={
              netWorth.netWorth < 0
                ? 'negative'
                : 'default'
            }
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
                tone="positive"
              />
            </div>

            <div className="mf-row-between">
              <span>
                {t('liabilities')}
              </span>

              <MoneyDisplay
                amount={netWorth.totalLiabilities}
                size="small"
                tone="negative"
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

      {/* SAFE TO SPEND */}

      {budget && safeToSpend ? (
        <Card
          variant="soft"
          className="mf-safe-to-spend"
          padding="large"
        >
          <div className="mf-stack">
            <div
              className="mf-row"
              style={{
                color: 'var(--positive)',
              }}
            >
              <Wallet size={21} />

              <span className="mf-hero-label">
                {t('safeToSpend')}
              </span>
            </div>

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
                `${safeCategoryName} büdcəsindən xərcləyə biləcəyin məbləğ`,
                `Amount available from your ${safeCategoryName} budget`,
              )}
            </p>

            <ProgressBar
              value={safeToSpend.spent}
              max={safeToSpend.allocated}
              color={
                safeToSpend.overspent
                  ? 'var(--negative)'
                  : 'var(--positive)'
              }
            />

            <div className="mf-safe-details">
              <div>
                <span>
                  {t('dailyLimit')}
                </span>

                <MoneyDisplay
                  amount={safeToSpend.dailyLimit}
                  size="large"
                  tone="positive"
                />
              </div>

              <div>
                <span>
                  {t('remainingDays')}
                </span>

                <strong>
                  {safeToSpend.remainingDays}
                </strong>
              </div>
            </div>

            {safeToSpend.overspent && (
              <Alert type="warning">
                {tr(
                  `${safeCategoryName} büdcəsinin limitini keçmisən.`,
                  `You have exceeded your ${safeCategoryName} budget.`,
                )}
              </Alert>
            )}
          </div>
        </Card>
      ) : (
        <Card
          variant="soft"
          className="mf-safe-to-spend"
          padding="large"
        >
          <div className="mf-stack">
            <div
              className="mf-row"
              style={{
                color: 'var(--positive)',
              }}
            >
              <Wallet size={21} />

              <span className="mf-hero-label">
                {t('safeToSpend')}
              </span>
            </div>

            <MoneyDisplay
              amount={0}
              size="hero"
              tone="positive"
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

      {/* MONTHLY BUDGET */}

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
              <div className="mf-two-column">
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    padding: 14,
                    minWidth: 0,
                    background:
                      'var(--navy-light)',
                    borderRadius:
                      'var(--radius-md)',
                  }}
                >
                  <span className="mf-muted-label">
                    {t('expectedIncome')}
                  </span>

                  <MoneyDisplay
                    amount={budget.expectedIncome}
                    size="medium"
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    padding: 14,
                    minWidth: 0,
                    background:
                      budget.remainingBudget < 0
                        ? 'var(--negative-light)'
                        : 'var(--positive-light)',
                    borderRadius:
                      'var(--radius-md)',
                  }}
                >
                  <span className="mf-muted-label">
                    {t('remainingBudget')}
                  </span>

                  <MoneyDisplay
                    amount={budget.remainingBudget}
                    size="medium"
                    tone="auto"
                  />
                </div>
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
                          ? 'var(--negative)'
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

      {/* UPCOMING PAYMENTS */}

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
                <div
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
                </div>

                <div className="mf-grow">
                  <strong>
                    {payment.title}
                  </strong>

                  <p className="mf-muted-label">
                    {formatDate(payment.dueDate)}
                    {' · '}
                    {payment.sourceType ===
                    'subscription'
                      ? t('subscriptions')
                      : tr(
                          'Borc ödənişi',
                          'Debt payment',
                        )}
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

      {/* NEW TRANSACTION */}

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