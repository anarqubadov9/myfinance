
import {
  useEffect,
  useState,
} from 'react';

import { useLiveQuery } from 'dexie-react-hooks';

import { CalendarDays } from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  MonthPicker,
  MoneyDisplay,
  MoneyInput,
  Select,
  Input,
  Modal,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
} from '../components';

import {
  useLanguage,
  getWeekdayNames,
  getPaymentStatusName,
  getCategoryName,
} from '../i18n';

import { db } from '../db/database';

import {
  getCalendarSummary,
  confirmScheduledPayment,
} from '../services/payments';

import type {
  CalendarPayment,
  CalendarSummary,
} from '../services/payments';

import { getAccounts } from '../services/accounts';
import { getMainCategories } from '../services/categories';

import {
  currentMonth,
  getMonthStart,
  getDaysInMonth,
  parseDate,
  today,
  formatDate,
} from '../utils/dates';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

type Filter = 'all' | 'pending' | 'paid';

interface PaymentCalendarPageProps {
  onBack: () => void;
}

export function PaymentCalendarPage({
  onBack,
}: PaymentCalendarPageProps) {
  const { t, language } = useLanguage();

  const [month, setMonth] =
    useState(currentMonth());

  const [selectedDay, setSelectedDay] =
    useState<string>();

  const [filter, setFilter] =
    useState<Filter>('all');

  const [summary, setSummary] =
    useState<CalendarSummary>();

  const [refresh, setRefresh] = useState(0);

  const [selected, setSelected] =
    useState<CalendarPayment>();

  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [interest, setInterest] = useState('0');
  const [interestCategoryId, setInterestCategoryId] =
    useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');

  const data = useLiveQuery(
    async () => {
      const [accounts, categories] =
        await Promise.all([
          getAccounts(),
          getMainCategories(),
        ]);

      return { accounts, categories };
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadCalendar() {
      try {
        const result =
          await getCalendarSummary(month);

        if (!cancelled) {
          setSummary(result);
          setPageError('');
        }
      } catch (reason) {
        if (!cancelled) {
          setPageError(
            reason instanceof Error
              ? reason.message
              : 'Calendar error',
          );
        }
      }
    }

    void loadCalendar();

    return () => {
      cancelled = true;
    };
  }, [month, refresh]);

  async function openPayment(
    payment: CalendarPayment,
  ) {
    if (
      payment.projected ||
      payment.status === 'paid' ||
      busy
    ) {
      return;
    }

    setAccountId('');
    setAmount(
      formatMoneyInput(payment.remainingAmount),
    );
    setDate(today());
    setInterest('0');
    setInterestCategoryId('');
    setError('');

    if (payment.sourceType === 'subscription') {
      const subscription =
        await db.subscriptions.get(
          payment.sourceId,
        );

      setAccountId(
        subscription?.accountId ?? '',
      );
    }

    setSelected(payment);
  }

  async function handleConfirm() {
    if (!selected || busy) return;

    setBusy(true);
    setError('');

    try {
      await confirmScheduledPayment({
        paymentId: selected.id,
        accountId: accountId || undefined,
        amount: toCents(amount),
        date,
        interestAmount:
          selected.sourceType === 'debt'
            ? toCents(interest || '0')
            : undefined,
        interestCategoryId:
          interestCategoryId || undefined,
      });

      setSelected(undefined);
      setRefresh(value => value + 1);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);
    }
  }

  const payments =
    summary?.month === month
      ? summary.payments
      : [];

  const firstDay = parseDate(
    getMonthStart(month),
  );

  const offset =
    (firstDay.getDay() + 6) % 7;

  const days = getDaysInMonth(month);

  const cells = Array.from(
    { length: offset + days },
    (_, index) =>
      index < offset
        ? null
        : index - offset + 1,
  );

  const filtered = payments.filter(payment => {
    if (
      selectedDay &&
      payment.dueDate !== selectedDay
    ) {
      return false;
    }

    if (filter === 'paid') {
      return payment.status === 'paid';
    }

    if (filter === 'pending') {
      return (
        payment.status === 'pending' ||
        payment.status === 'partial'
      );
    }

    return true;
  });

  return (
    <>
      <PageHeader
        title={t('paymentCalendar')}
        onBack={onBack}
      />

      <MonthPicker
        month={month}
        onChange={value => {
          setMonth(value);
          setSelectedDay(undefined);
        }}
      />

      {pageError && (
        <Alert type="error">{pageError}</Alert>
      )}

      {summary?.month === month && (
        <div className="mf-two-column">
          <Card>
            <div className="mf-stack">
              <span className="mf-muted-label">
                {t('pendingOutgoing')}
              </span>

              <MoneyDisplay
                amount={summary.pendingOutgoing}
                tone="negative"
                size="large"
              />
            </div>
          </Card>

          <Card>
            <div className="mf-stack">
              <span className="mf-muted-label">
                {t('pendingIncoming')}
              </span>

              <MoneyDisplay
                amount={summary.pendingIncoming}
                tone="positive"
                size="large"
              />
            </div>
          </Card>
        </div>
      )}

      <Card>
        <div className="mf-calendar-grid">
          {getWeekdayNames(language).map(day => (
            <span
              key={day}
              className="mf-calendar-weekday"
            >
              {day}
            </span>
          ))}

          {cells.map((day, index) => {
            if (day === null) {
              return <span key={`empty-${index}`} />;
            }

            const dayDate =
              `${month}-${String(day).padStart(2, '0')}`;

            const dayPayments = payments.filter(
              payment =>
                payment.dueDate === dayDate,
            );

            return (
              <button
                key={dayDate}
                type="button"
                aria-label={formatDate(dayDate)}
                aria-pressed={selectedDay === dayDate}
                className={[
                  'mf-calendar-day',
                  selectedDay === dayDate
                    ? 'mf-calendar-day--selected'
                    : '',
                  dayDate === today()
                    ? 'mf-calendar-day--today'
                    : '',
                ].filter(Boolean).join(' ')}
                onClick={() => {
                  setSelectedDay(
                    selectedDay === dayDate
                      ? undefined
                      : dayDate,
                  );
                }}
              >
                <span>{day}</span>

                <div className="mf-calendar-dots">
                  {dayPayments.slice(0, 3).map(
                    payment => (
                      <span
                        key={payment.id}
                        className="mf-calendar-dot"
                        style={{
                          backgroundColor:
                            payment.status === 'paid'
                              ? '#478565'
                              : payment.sourceType ===
                                  'subscription'
                                ? '#C5A263'
                                : payment.direction ===
                                    'incoming'
                                  ? '#478565'
                                  : '#B65C5C',
                        }}
                      />
                    ),
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="mf-filter-bar">
        {([
          'all',
          'pending',
          'paid',
        ] as const).map(item => (
          <button
            key={item}
            type="button"
            className={`mf-filter-button ${
              filter === item
                ? 'mf-filter-button--active'
                : ''
            }`}
            onClick={() => setFilter(item)}
          >
            {t(item)}
          </button>
        ))}
      </div>

      {selectedDay && (
        <div className="mf-row-between">
          <strong>{formatDate(selectedDay)}</strong>

          <Button
            variant="ghost"
            size="small"
            onClick={() => setSelectedDay(undefined)}
          >
            {t('viewAll')}
          </Button>
        </div>
      )}

      {summary?.month !== month && !pageError ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={t('noPayments')}
            icon={<CalendarDays size={28} />}
          />
        </Card>
      ) : (
        filtered.map(payment => (
          <Card key={payment.id}>
            <div className="mf-stack">
              <div className="mf-row-between">
                <strong>{payment.title}</strong>

                <MoneyDisplay
                  amount={
                    payment.status === 'paid'
                      ? payment.amount
                      : payment.remainingAmount
                  }
                  tone={
                    payment.direction === 'incoming'
                      ? 'positive'
                      : 'negative'
                  }
                />
              </div>

              <div className="mf-row-between">
                <span className="mf-muted-label">
                  {formatDate(payment.dueDate)}
                </span>

                <Badge
                  variant={
                    payment.status === 'paid'
                      ? 'success'
                      : payment.overdue
                        ? 'error'
                        : 'warning'
                  }
                >
                  {payment.projected
                    ? t('projected')
                    : getPaymentStatusName(
                      payment.status,
                      language,
                      payment.overdue,
                    )}
                </Badge>
              </div>

              {!payment.projected &&
                payment.status !== 'paid' &&
                payment.status !== 'cancelled' && (
                  <Button
                    fullWidth
                    variant="secondary"
                    onClick={() => {
                      void openPayment(payment);
                    }}
                  >
                    {t('confirmPayment')}
                  </Button>
                )}
            </div>
          </Card>
        ))
      )}

      <Modal
        open={selected !== undefined}
        title={t('confirmPayment')}
        busy={busy}
        onClose={() => {
          if (!busy) setSelected(undefined);
        }}
        footer={
          <Button
            fullWidth
            loading={busy}
            onClick={() => void handleConfirm()}
          >
            {t('confirmPayment')}
          </Button>
        }
      >
        <div className="mf-form">
          {selected && (
            <strong>{selected.title}</strong>
          )}

          <MoneyInput
            label={t('actualPaymentAmount')}
            value={amount}
            onChange={setAmount}
          />

          <Select
            label={t('paymentAccount')}
            value={accountId}
            options={
              data?.accounts.map(account => ({
                value: account.id,
                label: account.name,
              })) ?? []
            }
            placeholder={t('selectAccount')}
            onChange={event => {
              setAccountId(event.target.value);
            }}
          />

          <Input
            label={t('actualPaymentDate')}
            type="date"
            max={today()}
            value={date}
            onChange={event => {
              setDate(event.target.value);
            }}
          />

          {selected?.sourceType === 'debt' && (
            <>
              <MoneyInput
                label={t('interestAmount')}
                value={interest}
                onChange={setInterest}
              />

              {Number(
                interest.replace(',', '.'),
              ) > 0 && (
                <Select
                  label={t('interestCategory')}
                  value={interestCategoryId}
                  options={
                    data?.categories
                      .filter(category =>
                        category.type === (
                          selected.direction === 'incoming'
                            ? 'income'
                            : 'expense'
                        ),
                      )
                      .map(category => ({
                        value: category.id,
                        label: getCategoryName(
                          category,
                          language,
                        ),
                      })) ?? []
                  }
                  placeholder={t('selectCategory')}
                  onChange={event => {
                    setInterestCategoryId(
                      event.target.value,
                    );
                  }}
                />
              )}
            </>
          )}

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>
    </>
  );
}
