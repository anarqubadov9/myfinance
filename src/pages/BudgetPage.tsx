import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Pencil,
  ArrowLeftRight,
  Plus,
} from 'lucide-react';

import {
  Button,
  Card,
  CardHeader,
  PageHeader,
  MonthPicker,
  MoneyDisplay,
  MoneyInput,
  ProgressBar,
  AppIcon,
  Modal,
  Select,
  Input,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
  IconButton,
} from '../components';

import {
  useLanguage,
  getCategoryName,
} from '../i18n';

import {
  getOptionalBudgetSummary,
  createMonthlyBudget,
  updateExpectedIncome,
  setCategoryBudgetAmount,
  setCategoryBudgetPercentage,
  transferBudgetAllocation,
} from '../services/budgets';

import { currentMonth } from '../utils/dates';

import {
  toCents,
  formatMoneyInput,
  formatPercentage,
} from '../utils/money';

type Editor =
  | 'create'
  | 'income'
  | 'amount'
  | 'percentage'
  | 'transfer'
  | null;

export function BudgetPage() {
  const { t, language } = useLanguage();

  const [month, setMonth] =
    useState(currentMonth());

  const [editor, setEditor] =
    useState<Editor>(null);

  const [categoryId, setCategoryId] =
    useState('');

  const [targetCategoryId, setTargetCategoryId] =
    useState('');

  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = useLiveQuery(
    async () => ({
      summary: await getOptionalBudgetSummary(month),
    }),
    [month],
  );

  const summary = data?.summary;

  const closed =
    summary?.budget.status === 'closed';

  function openEditor(
    type: Editor,
    initialValue = '',
    selectedCategory = '',
  ) {
    setError('');
    setValue(initialValue);
    setCategoryId(selectedCategory);
    setTargetCategoryId('');
    setEditor(type);
  }

  function closeEditor() {
    if (busy) return;

    setEditor(null);
    setError('');
  }

  async function handleSave() {
    if (busy || !editor) return;

    setBusy(true);
    setError('');

    try {
      switch (editor) {
        case 'create':
          await createMonthlyBudget(
            month,
            toCents(value),
          );
          break;

        case 'income':
          await updateExpectedIncome(
            month,
            toCents(value),
          );
          break;

        case 'amount':
          await setCategoryBudgetAmount(
            month,
            categoryId,
            toCents(value),
          );
          break;

        case 'percentage': {
          const percentage = Number(
            value.trim().replace(',', '.'),
          );

          if (
            !value.trim() ||
            !Number.isFinite(percentage) ||
            percentage < 0
          ) {
            throw new Error(t('invalidAmount'));
          }

          await setCategoryBudgetPercentage(
            month,
            categoryId,
            percentage,
          );

          break;
        }

        case 'transfer':
          await transferBudgetAllocation(
            month,
            categoryId,
            targetCategoryId,
            toCents(value),
          );
          break;
      }

      setEditor(null);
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

  const categoryOptions =
    summary?.categories
      .filter(item => !item.category.archived)
      .map(item => ({
        value: item.category.id,
        label: getCategoryName(
          item.category,
          language,
        ),
      })) ?? [];

  const editorTitle =
    editor === 'create'
      ? t('createBudget')
      : editor === 'income'
        ? t('expectedIncome')
        : editor === 'percentage'
          ? t('percentage')
          : editor === 'transfer'
            ? t('reallocateBudget')
            : t('allocated');

  return (
    <>
      <PageHeader title={t('budget')} />

      <MonthPicker
        month={month}
        onChange={setMonth}
      />

      {!summary ? (
        <Card>
          <EmptyState
            title={t('noBudget')}
            actionLabel={t('createBudget')}
            onAction={() => openEditor('create')}
          />
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader
              title={t('monthlyBudget')}
              action={
                <Badge
                  variant={
                    closed ? 'neutral' : 'success'
                  }
                >
                  {closed ? t('closed') : t('open')}
                </Badge>
              }
            />

            <div className="mf-stack">
              <div className="mf-row-between">
                <span>{t('expectedIncome')}</span>

                <div className="mf-row">
                  <MoneyDisplay
                    amount={summary.expectedIncome}
                    size="large"
                  />

                  {!closed && (
                    <IconButton
                      label={t('edit')}
                      icon={<Pencil size={17} />}
                      onClick={() => openEditor(
                        'income',
                        formatMoneyInput(
                          summary.expectedIncome,
                        ),
                      )}
                    />
                  )}
                </div>
              </div>

              <div className="mf-row-between">
                <span>{t('actualIncome')}</span>

                <MoneyDisplay
                  amount={summary.actualIncome}
                  tone="positive"
                />
              </div>

              {summary.carryOver !== 0 && (
                <div className="mf-row-between">
                  <span>{t('carryOver')}</span>

                  <MoneyDisplay
                    amount={summary.carryOver}
                  />
                </div>
              )}

              <hr className="mf-divider" />

              <div className="mf-row-between">
                <span>{t('availableBudget')}</span>

                <MoneyDisplay
                  amount={summary.availableBudget}
                />
              </div>

              <div className="mf-row-between">
                <span>{t('allocated')}</span>

                <MoneyDisplay
                  amount={summary.totalAllocated}
                />
              </div>

              <ProgressBar
                value={summary.totalAllocated}
                max={summary.availableBudget}
                label={t('allocated')}
              />

              <div className="mf-row-between">
                <span>{t('unallocated')}</span>

                <MoneyDisplay
                  amount={summary.unallocated}
                  tone="auto"
                />
              </div>

              {summary.overAllocated && (
                <Alert type="error">
                  {t('overAllocated')}
                </Alert>
              )}

              {summary.underAllocated && (
                <Alert type="warning">
                  {t('underAllocated')}
                </Alert>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t('remainingBudget')}
            />

            <MoneyDisplay
              amount={summary.remainingBudget}
              size="hero"
              tone="auto"
            />

            <div className="mf-stack">
              <hr className="mf-divider" />

              <div className="mf-row-between">
                <span>{t('totalExpenses')}</span>

                <MoneyDisplay
                  amount={summary.totalExpenses}
                />
              </div>

              <div className="mf-row-between">
                <span>{t('totalSavings')}</span>

                <MoneyDisplay
                  amount={summary.totalSavings}
                />
              </div>

              <div className="mf-row-between">
                <span>{t('totalInvestments')}</span>

                <MoneyDisplay
                  amount={summary.totalInvestments}
                />
              </div>
            </div>
          </Card>

          <div className="mf-row-between">
            <h2 className="mf-section-title">
              {t('categories')}
            </h2>

            {!closed && (
              <Button
                variant="secondary"
                size="small"
                icon={<ArrowLeftRight size={17} />}
                onClick={() => openEditor('transfer')}
              >
                {t('transfer')}
              </Button>
            )}
          </div>

          {summary.categories.map(item => (
            <Card key={item.category.id}>
              <div className="mf-stack">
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

                  <MoneyDisplay
                    amount={item.remaining}
                    tone={
                      item.overspent
                        ? 'negative'
                        : 'default'
                    }
                  />
                </div>

                <ProgressBar
                  value={item.spent}
                  max={item.allocated}
                  color={item.category.color}
                  label={t('spent')}
                />

                <div className="mf-row-between">
                  <span>{t('spent')}</span>

                  <MoneyDisplay
                    amount={item.spent}
                    size="small"
                  />
                </div>

                <div className="mf-row-between">
                  <span>{t('allocated')}</span>

                  <MoneyDisplay
                    amount={item.allocated}
                  />
                </div>

                {!closed && !item.category.archived && (
                  <div className="mf-button-row">
                    <Button
                      variant="outline"
                      size="small"
                      onClick={() => openEditor(
                        'amount',
                        formatMoneyInput(
                          item.allocated,
                        ),
                        item.category.id,
                      )}
                    >
                      {t('amount')}
                      <Pencil size={14} />
                    </Button>

                    <Button
                      variant="outline"
                      size="small"
                      onClick={() => openEditor(
                        'percentage',
                        String(
                          Number(
                            item.percentage.toFixed(2),
                          ),
                        ),
                        item.category.id,
                      )}
                    >
                      {t('percentage')}
                      <Pencil size={14} />
                    </Button>
                  </div>
                )}

                {item.overspent && (
                  <Alert type="warning">
                    {t('overspent')}
                  </Alert>
                )}
              </div>
            </Card>
          ))}
        </>
      )}

      <Modal
        open={editor !== null}
        title={editorTitle}
        onClose={closeEditor}
        busy={busy}
        footer={
          <Button
            fullWidth
            loading={busy}
            icon={
              editor === 'create'
                ? <Plus size={18} />
                : undefined
            }
            onClick={() => void handleSave()}
          >
            {editor === 'create'
              ? t('createBudget')
              : t('save')}
          </Button>
        }
      >
        <div className="mf-form">
          {editor === 'transfer' && (
            <>
              <Select
                label={
                  language === 'az'
                    ? 'Mənbə kateqoriyası'
                    : 'From Category'
                }
                options={categoryOptions}
                placeholder={t('selectCategory')}
                value={categoryId}
                onChange={event => {
                  setCategoryId(event.target.value);
                }}
              />

              <Select
                label={
                  language === 'az'
                    ? 'Qəbul edən kateqoriya'
                    : 'To Category'
                }
                options={categoryOptions.filter(
                  option => option.value !== categoryId,
                )}
                placeholder={t('selectCategory')}
                value={targetCategoryId}
                onChange={event => {
                  setTargetCategoryId(
                    event.target.value,
                  );
                }}
              />
            </>
          )}

          {editor === 'percentage' ? (
            <Input
              label={t('percentage')}
              inputMode="decimal"
              value={value}
              onChange={event => {
                setValue(event.target.value);
              }}
            />
          ) : (
            <MoneyInput
              label={t('amount')}
              value={value}
              onChange={setValue}
            />
          )}

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>
    </>
  );
}