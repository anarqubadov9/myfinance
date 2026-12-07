
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  Plus,
  Repeat,
  Pencil,
  Trash2,
} from 'lucide-react';

import {
  Card,
  Button,
  PageHeader,
  IconButton,
  MoneyDisplay,
  MoneyInput,
  Input,
  Select,
  Textarea,
  Modal,
  Alert,
  Badge,
  EmptyState,
  LoadingState,
  ConfirmDialog,
} from '../components';

import {
  useLanguage,
  getCategoryName,
  getRecurrenceName,
} from '../i18n';

import type {
  Subscription,
  Recurrence,
} from '../db/types';

import {
  getSubscriptions,
  getSubscriptionTotals,
  createSubscription,
  updateSubscription,
  setSubscriptionActive,
  confirmSubscriptionPayment,
  getSubscriptionHistory,
  deleteSubscription,
} from '../services/subscriptions';

import { getAccounts } from '../services/accounts';
import { getCategories } from '../services/categories';

import {
  toCents,
  formatMoneyInput,
} from '../utils/money';

import {
  today,
  formatDate,
} from '../utils/dates';

type Editor =
  | 'create'
  | 'edit'
  | 'payment'
  | null;

interface SubscriptionsPageProps {
  onBack: () => void;
}

const frequencies: Recurrence[] = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
];

export function SubscriptionsPage({
  onBack,
}: SubscriptionsPageProps) {
  const { t, language } = useLanguage();

  const [showInactive, setShowInactive] =
    useState(false);

  const [editor, setEditor] =
    useState<Editor>(null);

  const [selected, setSelected] =
    useState<Subscription>();

  const [historyId, setHistoryId] =
    useState<string>();

  const [deleting, setDeleting] =
    useState<Subscription>();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [date, setDate] = useState(today());

  const [frequency, setFrequency] =
    useState<Recurrence>('monthly');

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');

  const data = useLiveQuery(
    async () => {
      const [
        subscriptions,
        totals,
        accounts,
        categories,
      ] = await Promise.all([
        getSubscriptions(true),
        getSubscriptionTotals(),
        getAccounts(),
        getCategories(),
      ]);

      return {
        subscriptions,
        totals,
        accounts,
        categories,
      };
    },
    [],
  );

  const history = useLiveQuery(
    () => historyId
      ? getSubscriptionHistory(historyId)
      : Promise.resolve([]),
    [historyId],
  );

  function openEditor(
    mode: Editor,
    subscription?: Subscription,
  ) {
    setSelected(subscription);
    setName(subscription?.name ?? '');
    setAmount(
      subscription
        ? formatMoneyInput(subscription.amount)
        : '',
    );
    setAccountId(subscription?.accountId ?? '');
    setCategoryId(subscription?.categoryId ?? '');
    setSubcategoryId(
      subscription?.subcategoryId ?? '',
    );
    setDate(
      mode === 'payment'
        ? today()
        : subscription?.nextPaymentDate ?? today(),
    );
    setFrequency(
      subscription?.frequency ?? 'monthly',
    );
    setNote(
      mode === 'payment'
        ? ''
        : subscription?.note ?? '',
    );
    setError('');
    setEditor(mode);
  }

  async function handleSave() {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      if (editor === 'payment' && selected) {
        await confirmSubscriptionPayment({
          subscriptionId: selected.id,
          accountId,
          amount: toCents(amount),
          date,
          expectedPaymentDate:
            selected.nextPaymentDate,
          note: note.trim() || undefined,
        });
      } else {
        const input = {
          name,
          amount: toCents(amount),
          accountId,
          categoryId,
          subcategoryId:
            subcategoryId || undefined,
          frequency,
          nextPaymentDate: date,
          note: note.trim() || undefined,
        };

        if (editor === 'create') {
          await createSubscription(input);
        }

        if (editor === 'edit' && selected) {
          await updateSubscription(
            selected.id,
            input,
          );
        }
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

  async function toggleActive(
    subscription: Subscription,
  ) {
    if (busy) return;

    setBusy(true);
    setPageError('');

    try {
      await setSubscriptionActive(
        subscription.id,
        !subscription.active,
      );
    } catch (reason) {
      setPageError(
        reason instanceof Error
          ? reason.message
          : t('unexpectedError'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <LoadingState />;

  const visible = data.subscriptions.filter(
    subscription =>
      showInactive
        ? !subscription.active
        : subscription.active,
  );

  const categories = data.categories.filter(
    category =>
      category.type === 'expense' &&
      !category.parentId,
  );

  const subcategories = data.categories.filter(
    category =>
      category.parentId === categoryId,
  );

  const editorTitle =
    editor === 'create'
      ? t('addSubscription')
      : editor === 'edit'
        ? t('editSubscription')
        : t('confirmPayment');

  return (
    <>
      <PageHeader
        title={t('subscriptions')}
        onBack={onBack}
        action={
          <IconButton
            label={t('addSubscription')}
            variant="primary"
            icon={<Plus size={24} />}
            onClick={() => openEditor('create')}
          />
        }
      />

      <Card variant="highlight">
        <div className="mf-stack">
          <span className="mf-hero-label">
            {t('monthlyCost')}
          </span>

          <MoneyDisplay
            amount={data.totals.monthly}
            size="hero"
          />

          <div className="mf-row-between">
            <span>{t('annualCost')}</span>

            <MoneyDisplay
              amount={data.totals.annual}
            />
          </div>

          <div className="mf-row-between">
            <span>{t('activeSubscriptions')}</span>
            <strong>{data.totals.activeCount}</strong>
          </div>
        </div>
      </Card>

      {pageError && (
        <Alert type="error">{pageError}</Alert>
      )}

      <div className="mf-filter-bar">
        <button
          type="button"
          className={`mf-filter-button ${
            !showInactive
              ? 'mf-filter-button--active'
              : ''
          }`}
          onClick={() => setShowInactive(false)}
        >
          {t('active')}
        </button>

        <button
          type="button"
          className={`mf-filter-button ${
            showInactive
              ? 'mf-filter-button--active'
              : ''
          }`}
          onClick={() => setShowInactive(true)}
        >
          {t('inactive')}
        </button>
      </div>

      {visible.length === 0 && (
        <Card>
          <EmptyState
            title={t('noSubscriptions')}
            icon={<Repeat size={28} />}
            actionLabel={t('addSubscription')}
            onAction={() => openEditor('create')}
          />
        </Card>
      )}

      {visible.map(subscription => (
        <Card key={subscription.id}>
          <div className="mf-stack">
            <div className="mf-row">
              <span className="mf-menu-icon">
                <Repeat size={22} />
              </span>

              <div className="mf-grow">
                <strong>{subscription.name}</strong>

                <p className="mf-muted-label">
                  {getRecurrenceName(
                    subscription.frequency,
                    language,
                  )}
                </p>
              </div>

              <MoneyDisplay
                amount={subscription.amount}
              />

              <IconButton
                label={t('edit')}
                icon={<Pencil size={17} />}
                onClick={() => openEditor(
                  'edit',
                  subscription,
                )}
              />
            </div>

            <div className="mf-row-between">
              <span>{t('nextPayment')}</span>

              <Badge
                variant={
                  subscription.active &&
                  subscription.nextPaymentDate < today()
                    ? 'error'
                    : 'neutral'
                }
              >
                {formatDate(
                  subscription.nextPaymentDate,
                )}
              </Badge>
            </div>

            {subscription.active && (
              <Button
                fullWidth
                onClick={() => openEditor(
                  'payment',
                  subscription,
                )}
              >
                {t('confirmPayment')}
              </Button>
            )}

            <div className="mf-button-row">
              <Button
                variant="secondary"
                size="small"
                onClick={() => {
                  setHistoryId(subscription.id);
                }}
              >
                {t('paymentHistory')}
              </Button>

              <Button
                variant="outline"
                size="small"
                disabled={busy}
                onClick={() => {
                  void toggleActive(subscription);
                }}
              >
                {subscription.active
                  ? t('deactivate')
                  : t('activate')}
              </Button>
            </div>
          </div>
        </Card>
      ))}

      <Modal
        open={editor !== null}
        title={editorTitle}
        busy={busy}
        onClose={() => {
          if (!busy) setEditor(null);
        }}
        footer={
          <Button
            fullWidth
            loading={busy}
            onClick={() => void handleSave()}
          >
            {editor === 'payment'
              ? t('confirmPayment')
              : t('save')}
          </Button>
        }
      >
        <div className="mf-form">
          {editor !== 'payment' && (
            <Input
              label={t('subscriptionName')}
              value={name}
              onChange={event => {
                setName(event.target.value);
              }}
              required
            />
          )}

          {editor === 'payment' && selected && (
            <Alert type="info">
              {selected.name} —{' '}
              {formatDate(
                selected.nextPaymentDate,
              )}
            </Alert>
          )}

          <MoneyInput
            label={
              editor === 'payment'
                ? t('actualPaymentAmount')
                : t('amount')
            }
            value={amount}
            onChange={setAmount}
            required
          />

          <Select
            label={t('paymentAccount')}
            value={accountId}
            options={data.accounts.map(
              account => ({
                value: account.id,
                label: account.name,
              }),
            )}
            placeholder={t('selectAccount')}
            onChange={event => {
              setAccountId(event.target.value);
            }}
            required
          />

          {editor !== 'payment' && (
            <>
              <Select
                label={t('category')}
                value={categoryId}
                options={categories.map(
                  category => ({
                    value: category.id,
                    label: getCategoryName(
                      category,
                      language,
                    ),
                  }),
                )}
                placeholder={t('selectCategory')}
                onChange={event => {
                  setCategoryId(event.target.value);
                  setSubcategoryId('');
                }}
              />

              {subcategories.length > 0 && (
                <Select
                  label={t('subcategory')}
                  value={subcategoryId}
                  options={subcategories.map(
                    category => ({
                      value: category.id,
                      label: getCategoryName(
                        category,
                        language,
                      ),
                    }),
                  )}
                  placeholder={t('noSubcategory')}
                  onChange={event => {
                    setSubcategoryId(
                      event.target.value,
                    );
                  }}
                />
              )}

              <Select
                label={t('frequency')}
                value={frequency}
                options={frequencies.map(
                  item => ({
                    value: item,
                    label: getRecurrenceName(
                      item,
                      language,
                    ),
                  }),
                )}
                onChange={event => {
                  setFrequency(
                    event.target.value as Recurrence,
                  );
                }}
              />
            </>
          )}

          <Input
            label={
              editor === 'payment'
                ? t('actualPaymentDate')
                : t('nextPaymentDate')
            }
            type="date"
            max={
              editor === 'payment'
                ? today()
                : undefined
            }
            value={date}
            onChange={event => {
              setDate(event.target.value);
            }}
            required
          />

          <Textarea
            label={t('note')}
            value={note}
            onChange={event => {
              setNote(event.target.value);
            }}
          />

          {error && (
            <Alert type="error">{error}</Alert>
          )}
        </div>
      </Modal>

      <Modal
        open={historyId !== undefined}
        title={t('paymentHistory')}
        onClose={() => setHistoryId(undefined)}
      >
        <div className="mf-stack">
          {!history ? (
            <LoadingState />
          ) : history.length === 0 ? (
            <EmptyState
              title={t('noTransactions')}
            />
          ) : (
            history.map(transaction => (
              <div
                key={transaction.id}
                className="mf-row-between"
              >
                <span>
                  {formatDate(transaction.date)}
                </span>

                <MoneyDisplay
                  amount={transaction.amount}
                />
              </div>
            ))
          )}

          <Button
            variant="danger"
            icon={<Trash2 size={17} />}
            onClick={() => {
              setDeleting(
                data.subscriptions.find(
                  item => item.id === historyId,
                ),
              );

              setHistoryId(undefined);
            }}
          >
            {t('delete')}
          </Button>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== undefined}
        title={t('delete')}
        message={t('confirmDelete')}
        danger
        onClose={() => setDeleting(undefined)}
        onConfirm={async () => {
          if (deleting) {
            await deleteSubscription(deleting.id);
          }
        }}
      />
    </>
  );
}
