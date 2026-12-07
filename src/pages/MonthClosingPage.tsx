
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Card,
  Button,
  PageHeader,
  MonthPicker,
  MoneyDisplay,
  MoneyInput,
  Select,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
  ConfirmDialog,
} from '../components';

import { useLanguage } from '../i18n';

import {
  getMonthClosingPreview,
  getMonthClosing,
  closeMonth,
  reopenMonth,
} from '../services/monthClosing';

import { getBudget } from '../services/budgets';

import {
  getAccountsWithBalances,
} from '../services/accounts';

import {
  currentMonth,
  getMonthEnd,
  today,
} from '../utils/dates';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

interface MonthClosingPageProps {
  onBack: () => void;
}

export function MonthClosingPage({
  onBack,
}: MonthClosingPageProps) {
  const { language, t } = useLanguage();

  const tr = (az: string, en: string) =>
    language === 'az' ? az : en;

  const [month, setMonth] =
    useState(currentMonth());

  const [savings, setSavings] = useState('0');
  const [investment, setInvestment] = useState('0');
  const [carry, setCarry] = useState('0');

  const [sourceId, setSourceId] = useState('');
  const [savingsId, setSavingsId] = useState('');
  const [investmentId, setInvestmentId] =
    useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [confirmation, setConfirmation] =
    useState<'close' | 'reopen' | null>(null);

  const data = useLiveQuery(async () => {
    const budget = await getBudget(month);
    const accounts = await getAccountsWithBalances();

    if (!budget) {
      return {
        preview: null,
        closing: null,
        accounts,
      };
    }

    const [preview, closing] =
      await Promise.all([
        getMonthClosingPreview(month),
        getMonthClosing(month),
      ]);

    return { preview, closing, accounts };
  }, [month]);

  function readAmount(value: string) {
    try {
      return toCents(value || '0');
    } catch {
      return NaN;
    }
  }

  const savingsAmount = readAmount(savings);
  const investmentAmount = readAmount(investment);
  const carryAmount = readAmount(carry);

  const distributed =
    savingsAmount + investmentAmount + carryAmount;

  const validDistribution = [
    savingsAmount,
    investmentAmount,
    carryAmount,
  ].every(
    value => Number.isSafeInteger(value) && value >= 0,
  );

  const preview = data?.preview;

  const distributable =
    preview?.distributableAmount ?? 0;

  const difference = distributable - distributed;

  function resetForm() {
    setSavings('0');
    setInvestment('0');
    setCarry('0');
    setSourceId('');
    setSavingsId('');
    setInvestmentId('');
    setError('');
  }

  function quickAllocate(
    target: 'savings' | 'investment' | 'carry' | 'split',
  ) {
    const half = Math.floor(distributable / 2);

    setSavings(formatMoneyInput(
      target === 'savings'
        ? distributable
        : target === 'split'
          ? half
          : 0,
    ));

    setInvestment(formatMoneyInput(
      target === 'investment'
        ? distributable
        : target === 'split'
          ? distributable - half
          : 0,
    ));

    setCarry(formatMoneyInput(
      target === 'carry'
        ? distributable
        : 0,
    ));
  }

  async function handleConfirm() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      if (confirmation === 'reopen') {
        await reopenMonth(month);
      }

      if (confirmation === 'close') {
        if (
          !validDistribution ||
          difference !== 0
        ) {
          throw new Error(
            tr(
              'Bütün qalıq düzgün bölüşdürülməlidir.',
              'The full remaining amount must be allocated correctly.',
            ),
          );
        }

        await closeMonth({
          month,
          savingsAllocation: savingsAmount,
          investmentAllocation: investmentAmount,
          carryOverAllocation: carryAmount,
          sourceAccountId: sourceId || undefined,
          savingsAccountId: savingsId || undefined,
          investmentAccountId:
            investmentId || undefined,
        });
      }

      setConfirmation(null);
      resetForm();
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : t('unexpectedError');

      setError(message);
      throw new Error(message);
    } finally {
      setBusy(false);
    }
  }

  const sourceAccounts =
    data?.accounts.filter(account =>
      account.type === 'bank' ||
      account.type === 'cash',
    ) ?? [];

  const savingsAccounts =
    data?.accounts.filter(
      account => account.type === 'savings',
    ) ?? [];

  const investmentAccounts =
    data?.accounts.filter(
      account => account.type === 'investment',
    ) ?? [];

  const sourceBalance = sourceAccounts.find(
    account => account.id === sourceId,
  )?.balance ?? 0;

  const transferAmount =
    savingsAmount + investmentAmount;

  const accountsValid =
    (transferAmount === 0 ||
      (
        Boolean(sourceId) &&
        sourceBalance >= transferAmount
      )) &&
    (savingsAmount === 0 || Boolean(savingsId)) &&
    (investmentAmount === 0 || Boolean(investmentId));

  const closed = preview?.status === 'closed';

  const canClose =
    Boolean(preview) &&
    !closed &&
    getMonthEnd(month) <= today() &&
    validDistribution &&
    difference === 0 &&
    accountsValid &&
    !busy;

  return (
    <>
      <PageHeader
        title={tr('Ayın bağlanması', 'Month closing')}
        onBack={onBack}
      />

      <MonthPicker
        month={month}
        onChange={value => {
          setMonth(value);
          resetForm();
        }}
      />

      {!data ? (
        <LoadingState />
      ) : !preview ? (
        <Card>
          <EmptyState title={t('noBudget')} />
        </Card>
      ) : (
        <>
          <Card>
            <div className="mf-stack">
              <div className="mf-row-between">
                <strong>
                  {tr('Aylıq yekun', 'Monthly summary')}
                </strong>

                <Badge variant={
                  closed ? 'neutral' : 'success'
                }>
                  {closed ? t('closed') : t('open')}
                </Badge>
              </div>

              <div className="mf-row-between">
                <span>{t('expectedIncome')}</span>
                <MoneyDisplay amount={preview.expectedIncome} />
              </div>

              <div className="mf-row-between">
                <span>{t('actualIncome')}</span>
                <MoneyDisplay amount={preview.actualIncome} />
              </div>

              <div className="mf-row-between">
                <span>{t('carryOver')}</span>
                <MoneyDisplay amount={preview.carryOver} />
              </div>

              <div className="mf-row-between">
                <span>{t('totalExpenses')}</span>
                <MoneyDisplay amount={preview.totalExpenses} />
              </div>

              <div className="mf-row-between">
                <span>{t('totalSavings')}</span>
                <MoneyDisplay amount={preview.totalSavings} />
              </div>

              <div className="mf-row-between">
                <span>{t('totalInvestments')}</span>
                <MoneyDisplay amount={preview.totalInvestments} />
              </div>

              <div className="mf-row-between">
                <span>
                  {tr('Borc üzrə pul axını', 'Debt cash flow')}
                </span>

                <MoneyDisplay
                  amount={preview.debtCashFlow}
                  tone="auto"
                  showPlus
                />
              </div>

              <hr className="mf-divider" />

              <span className="mf-muted-label">
                {tr('Faktiki qalıq', 'Actual remainder')}
              </span>

              <MoneyDisplay
                amount={
                  data.closing?.remainingAmount ??
                  preview.remainingAmount
                }
                size="hero"
                tone="auto"
              />
            </div>
          </Card>

          {closed && data.closing ? (
            <Card>
              <div className="mf-stack">
                <strong>
                  {tr('Yekun bölgü', 'Final allocation')}
                </strong>

                <div className="mf-row-between">
                  <span>{tr('Yığım', 'Savings')}</span>
                  <MoneyDisplay
                    amount={data.closing.savingsAllocation}
                  />
                </div>

                <div className="mf-row-between">
                  <span>{tr('İnvestisiya', 'Investment')}</span>
                  <MoneyDisplay
                    amount={data.closing.investmentAllocation}
                  />
                </div>

                <div className="mf-row-between">
                  <span>{tr('Növbəti aya', 'Next month')}</span>
                  <MoneyDisplay
                    amount={data.closing.carryOverAllocation}
                  />
                </div>

                <Button
                  fullWidth
                  variant="outline"
                  onClick={() => {
                    setConfirmation('reopen');
                  }}
                >
                  {tr('Ayı yenidən aç', 'Reopen month')}
                </Button>
              </div>
            </Card>
          ) : (
            <>
              {preview.deficit > 0 && (
                <Alert type="warning">
                  {tr(
                    'Bu ay mənfi qalıqla başa çatır.',
                    'This month ends with a deficit.',
                  )}

                  {' '}

                  <MoneyDisplay
                    amount={-preview.deficit}
                    tone="negative"
                  />
                </Alert>
              )}

              {preview.debtCashFlow > 0 && (
                <Alert type="warning">
                  {tr(
                    'Qalıqda borcdan daxil olan vəsait ola bilər. Bu məbləği avtomatik olaraq qazanc hesab etmə.',
                    'The remainder may include borrowed funds. Do not treat this amount automatically as earnings.',
                  )}
                </Alert>
              )}

              <Card>
                <div className="mf-stack">
                  <strong>
                    {tr('Qalığı bölüşdür', 'Allocate remainder')}
                  </strong>

                  <MoneyDisplay
                    amount={distributable}
                    size="large"
                  />

                  <div className="mf-quick-allocation">
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => quickAllocate('savings')}
                    >
                      {tr('Hamısı yığıma', 'All to savings')}
                    </Button>

                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => quickAllocate('investment')}
                    >
                      {tr('Hamısı investisiyaya', 'All to investment')}
                    </Button>

                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => quickAllocate('carry')}
                    >
                      {tr('Hamısı növbəti aya', 'All to next month')}
                    </Button>

                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => quickAllocate('split')}
                    >
                      50 / 50
                    </Button>
                  </div>

                  <MoneyInput
                    label={tr('Yığım', 'Savings')}
                    value={savings}
                    onChange={setSavings}
                  />

                  <MoneyInput
                    label={tr('İnvestisiya', 'Investment')}
                    value={investment}
                    onChange={setInvestment}
                  />

                  <MoneyInput
                    label={tr('Növbəti aya keçən', 'Carry over')}
                    value={carry}
                    onChange={setCarry}
                  />

                  <hr className="mf-divider" />

                  <div className="mf-row-between">
                    <span>
                      {tr('Bölüşdürülməmiş', 'Unallocated')}
                    </span>

                    {validDistribution ? (
                      <MoneyDisplay
                        amount={difference}
                        tone="auto"
                      />
                    ) : (
                      <strong>—</strong>
                    )}
                  </div>

                  {validDistribution && difference !== 0 && (
                    <Alert type="warning">
                      {tr(
                        'Bölgünün cəmi qalıqla bərabər olmalıdır.',
                        'Total allocations must equal the remainder.',
                      )}
                    </Alert>
                  )}
                </div>
              </Card>

              {transferAmount > 0 && (
                <Card>
                  <div className="mf-form">
                    <strong>
                      {tr('Köçürmə hesabları', 'Transfer accounts')}
                    </strong>

                    <Select
                      label={t('fromAccount')}
                      value={sourceId}
                      options={sourceAccounts.map(account => ({
                        value: account.id,
                        label: account.name,
                      }))}
                      placeholder={t('selectAccount')}
                      onChange={event => {
                        setSourceId(event.target.value);
                      }}
                    />

                    {sourceId && (
                      <div className="mf-row-between">
                        <span>{t('currentBalance')}</span>
                        <MoneyDisplay amount={sourceBalance} />
                      </div>
                    )}

                    {savingsAmount > 0 && (
                      <Select
                        label={tr('Yığım hesabı', 'Savings account')}
                        value={savingsId}
                        options={savingsAccounts.map(account => ({
                          value: account.id,
                          label: account.name,
                        }))}
                        placeholder={t('selectAccount')}
                        onChange={event => {
                          setSavingsId(event.target.value);
                        }}
                      />
                    )}

                    {investmentAmount > 0 && (
                      <Select
                        label={tr(
                          'İnvestisiya hesabı',
                          'Investment account',
                        )}
                        value={investmentId}
                        options={investmentAccounts.map(account => ({
                          value: account.id,
                          label: account.name,
                        }))}
                        placeholder={t('selectAccount')}
                        onChange={event => {
                          setInvestmentId(event.target.value);
                        }}
                      />
                    )}

                    <Alert type="info">
                      {tr(
                        'Köçürmələr tətbiqdə qeydə alınacaq. Bank hesablarında köçürməni özün etməlisən.',
                        'Transfers will be recorded in the app. You must make the actual bank transfers yourself.',
                      )}
                    </Alert>
                  </div>
                </Card>
              )}

              {getMonthEnd(month) > today() && (
                <Alert type="info">
                  {tr(
                    'Ayı yalnız sonuncu təqvim günündən etibarən bağlamaq mümkündür.',
                    'The month can only be closed from its final calendar day.',
                  )}
                </Alert>
              )}

              <Button
                fullWidth
                disabled={!canClose}
                onClick={() => {
                  setConfirmation('close');
                }}
              >
                {tr('Ayı bağla', 'Close month')}
              </Button>
            </>
          )}
        </>
      )}

      {error && (
        <Alert type="error">{error}</Alert>
      )}

      <ConfirmDialog
        open={confirmation !== null}
        title={
          confirmation === 'reopen'
            ? tr('Ayı yenidən aç', 'Reopen month')
            : tr('Ayı bağla', 'Close month')
        }
        message={
          confirmation === 'reopen'
            ? tr(
              'Tətbiqdə ayın bağlanması zamanı yaradılan köçürmələr geri qaytarılacaq. Bank əməliyyatları avtomatik dəyişməyəcək.',
              'Closing transfers will be reversed in the app. Actual bank transactions will not change automatically.',
            )
            : tr(
              'Bölgünü təsdiqləyib ayı bağlamaq istəyirsən?',
              'Do you want to confirm the allocation and close the month?',
            )
        }
        onClose={() => {
          if (!busy) setConfirmation(null);
        }}
        onConfirm={handleConfirm}
      />
    </>
  );
}
