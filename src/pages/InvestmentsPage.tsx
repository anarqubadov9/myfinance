
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TrendingUp } from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  MoneyDisplay,
  MoneyInput,
  Modal,
  Alert,
  EmptyState,
  LoadingState,
  Input,
} from '../components';

import { useLanguage } from '../i18n';

import {
  getInvestments,
  getInvestmentTotals,
  getInvestmentHistory,
  updateInvestmentValue,
} from '../services/investments';

import type {
  InvestmentSummary,
} from '../services/investments';

import {
  toCents,
  formatMoneyInput,
  formatPercentage,
} from '../utils/money';

import { formatDate } from '../utils/dates';

interface InvestmentsPageProps {
  onBack: () => void;
}

export function InvestmentsPage({
  onBack,
}: InvestmentsPageProps) {
  const { language, t } = useLanguage();

  const tr = (az: string, en: string) =>
    language === 'az' ? az : en;

  const [selected, setSelected] =
    useState<InvestmentSummary>();

  const [historyId, setHistoryId] =
    useState<string>();

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = useLiveQuery(async () => {
    const [investments, totals] =
      await Promise.all([
        getInvestments(),
        getInvestmentTotals(),
      ]);

    return { investments, totals };
  }, []);

  const history = useLiveQuery(
    () => historyId
      ? getInvestmentHistory(historyId)
      : Promise.resolve([]),
    [historyId],
  );

  function openEditor(
    investment: InvestmentSummary,
  ) {
    setSelected(investment);
    setAmount(
      formatMoneyInput(investment.currentValue),
    );
    setNote('');
    setError('');
  }

  async function handleSave() {
    if (!selected || busy) return;

    setBusy(true);
    setError('');

    try {
      await updateInvestmentValue({
        accountId: selected.accountId,
        marketValue: toCents(amount),
        note: note.trim() || undefined,
      });

      setSelected(undefined);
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

  if (!data) return <LoadingState />;

  const totalValue = data.investments.reduce(
    (sum, item) => sum + item.currentValue,
    0,
  );

  const totalContributions =
    data.investments.reduce(
      (sum, item) => sum + item.netContributions,
      0,
    );

  const totalValuation =
    data.investments.reduce(
      (sum, item) =>
        sum + item.totalValuationChange,
      0,
    );

  return (
    <>
      <PageHeader
        title={tr('İnvestisiyalar', 'Investments')}
        onBack={onBack}
      />

      <Card variant="highlight" padding="large">
        <div className="mf-stack">
          <span className="mf-hero-label">
            {tr('Cari investisiya dəyəri', 'Current investment value')}
          </span>

          <MoneyDisplay
            amount={totalValue}
            size="hero"
          />

          <div className="mf-row-between">
            <span>
              {tr('Xalis yatırılan məbləğ', 'Net contributions')}
            </span>

            <MoneyDisplay amount={totalContributions} />
          </div>

          <div className="mf-row-between">
            <span>
              {tr('Dəyər dəyişikliyi', 'Valuation change')}
            </span>

            <MoneyDisplay
              amount={totalValuation}
              tone="auto"
              showPlus
            />
          </div>
        </div>
      </Card>

      {data.investments.length === 0 && (
        <Card>
          <EmptyState
            icon={<TrendingUp size={28} />}
            title={tr(
              'İnvestisiya hesabı yoxdur',
              'No investment accounts',
            )}
          />

          <p className="mf-muted-label">
            {tr(
              'Hesablar bölməsindən investisiya hesabı əlavə et.',
              'Add an investment account from Accounts.',
            )}
          </p>
        </Card>
      )}

      {data.investments.map(investment => (
        <Card key={investment.accountId}>
          <div className="mf-stack">
            <div className="mf-row-between">
              <strong>{investment.accountName}</strong>

              <MoneyDisplay
                amount={investment.currentValue}
                size="large"
              />
            </div>

            <div className="mf-row-between">
              <span>
                {tr('İlkin dəyər', 'Initial value')}
              </span>

              <MoneyDisplay
                amount={investment.initialValue}
              />
            </div>

            <div className="mf-row-between">
              <span>
                {tr('Əlavə yatırımlar', 'Contributions')}
              </span>

              <MoneyDisplay
                amount={investment.totalContributions}
              />
            </div>

            <div className="mf-row-between">
              <span>
                {tr('Çıxarılan məbləğ', 'Withdrawals')}
              </span>

              <MoneyDisplay
                amount={investment.totalWithdrawals}
              />
            </div>

            <div className="mf-row-between">
              <span>
                {tr('Xalis yatırılan məbləğ', 'Net contributions')}
              </span>

              <MoneyDisplay
                amount={investment.netContributions}
              />
            </div>

            <hr className="mf-divider" />

            <div className="mf-row-between">
              <span>
                {tr('Dəyər dəyişikliyi', 'Valuation change')}
              </span>

              <MoneyDisplay
                amount={investment.totalValuationChange}
                tone="auto"
                showPlus
              />
            </div>

            {investment.otherBalanceChanges !== 0 && (
              <div className="mf-row-between">
                <span>
                  {tr('Digər dəyişikliklər', 'Other balance changes')}
                </span>

                <MoneyDisplay
                  amount={investment.otherBalanceChanges}
                  tone="auto"
                />
              </div>
            )}

            {investment.returnPercentage !== null && (
              <div className="mf-row-between">
                <span>
                  {tr('Sadə gəlirlilik', 'Simple return')}
                </span>

                <strong className={
                  investment.returnPercentage >= 0
                    ? 'text-positive'
                    : 'text-negative'
                }>
                  {formatPercentage(
                    investment.returnPercentage,
                  )}
                </strong>
              </div>
            )}

            {investment.lastValuationDate && (
              <p className="mf-muted-label">
                {tr('Son yenilənmə', 'Last update')}:{' '}
                {formatDate(
                  investment.lastValuationDate,
                )}
              </p>
            )}

            <Button
              fullWidth
              onClick={() => openEditor(investment)}
            >
              {t('updateValue')}
            </Button>

            <Button
              fullWidth
              variant="secondary"
              onClick={() => {
                setHistoryId(investment.accountId);
              }}
            >
              {tr('Dəyər tarixçəsi', 'Valuation history')}
            </Button>
          </div>
        </Card>
      ))}

      <Modal
        open={selected !== undefined}
        title={t('updateValue')}
        busy={busy}
        onClose={() => {
          if (!busy) setSelected(undefined);
        }}
        footer={
          <Button
            fullWidth
            loading={busy}
            onClick={() => void handleSave()}
          >
            {t('save')}
          </Button>
        }
      >
        <div className="mf-form">
          <strong>{selected?.accountName}</strong>

          <MoneyInput
            label={t('marketValue')}
            value={amount}
            onChange={setAmount}
          />

          <Input
            label={t('note')}
            value={note}
            onChange={event => {
              setNote(event.target.value);
            }}
          />

          <Alert type="info">
            {tr(
              'Yeni dəyər gəlir və ya xərc kimi qeydə alınmayacaq.',
              'The new value will not be recorded as income or expense.',
            )}
          </Alert>

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>

      <Modal
        open={historyId !== undefined}
        title={tr('Dəyər tarixçəsi', 'Valuation history')}
        onClose={() => setHistoryId(undefined)}
      >
        <div className="mf-stack">
          {!history ? (
            <LoadingState />
          ) : history.length === 0 ? (
            <EmptyState title={t('noTransactions')} />
          ) : (
            history.map(item => (
              <div
                key={item.id}
                className="mf-row-between"
              >
                <div className="mf-grow">
                  <strong>{formatDate(item.date)}</strong>

                  {item.note && (
                    <p className="mf-muted-label">
                      {item.note}
                    </p>
                  )}
                </div>

                <MoneyDisplay amount={item.marketValue} />
              </div>
            ))
          )}
        </div>
      </Modal>
    </>
  );
}
