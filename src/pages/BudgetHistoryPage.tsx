
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  History,
} from 'lucide-react';

import {
  Card,
  PageHeader,
  IconButton,
  MoneyDisplay,
  ProgressBar,
  Badge,
  EmptyState,
  LoadingState,
} from '../components';

import {
  useLanguage,
  getCategoryName,
} from '../i18n';

import {
  getBudgetHistory,
  getBudgetSummary,
} from '../services/budgets';

import {
  getMonthClosingHistory,
} from '../services/monthClosing';

import { parseDate } from '../utils/dates';

interface BudgetHistoryPageProps {
  onBack: () => void;
}

export function BudgetHistoryPage({
  onBack,
}: BudgetHistoryPageProps) {
  const { language, t } = useLanguage();

  const tr = (az: string, en: string) =>
    language === 'az' ? az : en;

  const [year, setYear] = useState(
    new Date().getFullYear(),
  );

  const [expanded, setExpanded] =
    useState<string>();

  const data = useLiveQuery(async () => {
    const budgets = await getBudgetHistory();

    const filtered = budgets.filter(
      budget => budget.month.startsWith(`${year}-`),
    );

    const summaries = await Promise.all(
      filtered.map(
        budget => getBudgetSummary(budget.month),
      ),
    );

    const closings = await getMonthClosingHistory();

    return {
      summaries,
      closings,
    };
  }, [year]);

  function monthName(month: string) {
    return new Intl.DateTimeFormat(
      language === 'az' ? 'az-AZ' : 'en-GB',
      {
        month: 'long',
        year: 'numeric',
      },
    ).format(parseDate(`${month}-01`));
  }

  return (
    <>
      <PageHeader
        title={tr('Büdcə tarixçəsi', 'Budget history')}
        onBack={onBack}
      />

      <Card>
        <div className="mf-row-between">
          <IconButton
            label={tr('Əvvəlki il', 'Previous year')}
            icon={<ChevronLeft size={22} />}
            onClick={() => {
              setYear(value => value - 1);
              setExpanded(undefined);
            }}
          />

          <strong className="mf-year-label">
            {year}
          </strong>

          <IconButton
            label={tr('Növbəti il', 'Next year')}
            icon={<ChevronRight size={22} />}
            onClick={() => {
              setYear(value => value + 1);
              setExpanded(undefined);
            }}
          />
        </div>
      </Card>

      {!data ? (
        <LoadingState />
      ) : data.summaries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<History size={28} />}
            title={tr(
              'Bu il üçün büdcə tarixçəsi yoxdur',
              'No budget history for this year',
            )}
          />
        </Card>
      ) : (
        data.summaries.map(summary => {
          if (!summary) return null;

          const month = summary.budget.month;

          const closing = data.closings.find(
            item =>
              item.month === month &&
              item.status === 'closed',
          );

          const isExpanded = expanded === month;

          return (
            <Card key={month}>
              <div className="mf-stack">
                <button
                  type="button"
                  className="mf-history-toggle"
                  aria-expanded={isExpanded}
                  onClick={() => {
                    setExpanded(
                      isExpanded ? undefined : month,
                    );
                  }}
                >
                  <strong>{monthName(month)}</strong>

                  <div className="mf-row">
                    <Badge variant={
                      summary.budget.status === 'closed'
                        ? 'neutral'
                        : 'success'
                    }>
                      {summary.budget.status === 'closed'
                        ? t('closed')
                        : t('open')}
                    </Badge>

                    <ChevronDown
                      size={19}
                      style={{
                        transform: isExpanded
                          ? 'rotate(180deg)'
                          : undefined,
                      }}
                    />
                  </div>
                </button>

                <div className="mf-row-between">
                  <span>{t('actualIncome')}</span>

                  <MoneyDisplay
                    amount={
                      closing?.actualIncome ??
                      summary.actualIncome
                    }
                    tone="positive"
                  />
                </div>

                <div className="mf-row-between">
                  <span>{t('totalExpenses')}</span>

                  <MoneyDisplay
                    amount={
                      closing?.totalExpenses ??
                      summary.totalExpenses
                    }
                  />
                </div>

                <div className="mf-row-between">
                  <span>{t('totalSavings')}</span>

                  <MoneyDisplay
                    amount={closing
                      ? closing.totalSavings +
                        closing.savingsAllocation
                      : summary.totalSavings}
                  />
                </div>

                <div className="mf-row-between">
                  <span>{t('totalInvestments')}</span>

                  <MoneyDisplay
                    amount={closing
                      ? closing.totalInvestments +
                        closing.investmentAllocation
                      : summary.totalInvestments}
                  />
                </div>

                <hr className="mf-divider" />

                <div className="mf-row-between">
                  <span>
                    {closing
                      ? tr(
                        'Bağlanmadan əvvəl qalıq',
                        'Remainder before closing',
                      )
                      : t('remainingBudget')}
                  </span>

                  <MoneyDisplay
                    amount={
                      closing?.remainingAmount ??
                      summary.remainingBudget
                    }
                    tone="auto"
                  />
                </div>

                {isExpanded && (
                  <div className="mf-stack">
                    <hr className="mf-divider" />

                    <div className="mf-row-between">
                      <span>{t('expectedIncome')}</span>

                      <MoneyDisplay
                        amount={summary.expectedIncome}
                      />
                    </div>

                    <div className="mf-row-between">
                      <span>{t('carryOver')}</span>

                      <MoneyDisplay
                        amount={summary.carryOver}
                      />
                    </div>

                    {summary.categories.map(item => (
                      <div
                        key={item.category.id}
                        className="mf-history-category"
                      >
                        <strong>
                          {getCategoryName(
                            item.category,
                            language,
                          )}
                        </strong>

                        <ProgressBar
                          value={item.spent}
                          max={item.allocated}
                          color={item.category.color}
                          label={t('spent')}
                        />

                        <div className="mf-row-between">
                          <span>{t('allocated')}</span>
                          <MoneyDisplay
                            amount={item.allocated}
                            size="small"
                          />
                        </div>

                        <div className="mf-row-between">
                          <span>{t('spent')}</span>
                          <MoneyDisplay
                            amount={item.spent}
                            size="small"
                          />
                        </div>

                        <div className="mf-row-between">
                          <span>
                            {tr('Qalıq', 'Remaining')}
                          </span>

                          <MoneyDisplay
                            amount={item.remaining}
                            size="small"
                            tone="auto"
                          />
                        </div>
                      </div>
                    ))}

                    {closing && (
                      <>
                        <hr className="mf-divider" />

                        <strong>
                          {tr('Ayın yekun bölgüsü', 'Closing allocation')}
                        </strong>

                        <div className="mf-row-between">
                          <span>{tr('Yığıma', 'To savings')}</span>

                          <MoneyDisplay
                            amount={closing.savingsAllocation}
                          />
                        </div>

                        <div className="mf-row-between">
                          <span>
                            {tr('İnvestisiyaya', 'To investment')}
                          </span>

                          <MoneyDisplay
                            amount={closing.investmentAllocation}
                          />
                        </div>

                        <div className="mf-row-between">
                          <span>
                            {tr('Növbəti aya', 'Next month')}
                          </span>

                          <MoneyDisplay
                            amount={closing.carryOverAllocation}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </Card>
          );
        })
      )}
    </>
  );
}
