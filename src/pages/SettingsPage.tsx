
import { useState } from 'react';

import { useLiveQuery } from 'dexie-react-hooks';

import {
  Globe,
  Euro,
  Sun,
  Database,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';

import {
  Card,
  CardHeader,
  PageHeader,
  Select,
  Alert,
  LoadingState,
} from '../components';

import type { AppPage } from '../components';

import {
  useLanguage,
  getCategoryName,
} from '../i18n';

import type { Language } from '../db/types';

import { db } from '../db/database';

import {
  getMainCategories,
  setSafeToSpendCategory,
} from '../services/categories';

import {
  getApplicationInformation,
} from '../services/settings';

interface SettingsPageProps {
  onBack: () => void;
  onNavigate: (page: AppPage) => void;
}

export function SettingsPage({
  onBack,
  onNavigate,
}: SettingsPageProps) {
  const {
    t,
    language,
    setLanguage,
  } = useLanguage();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = useLiveQuery(
    async () => {
      const [settings, categories] =
        await Promise.all([
          db.settings.get('settings'),
          getMainCategories(),
        ]);

      return {
        settings,
        categories: categories.filter(
          category => category.type === 'expense',
        ),
      };
    },
    [],
  );

  const app = getApplicationInformation();

  async function changeLanguage(
    value: Language,
  ) {
    setBusy(true);
    setError('');

    try {
      await setLanguage(value);
    } catch {
      setError(t('unexpectedError'));
    } finally {
      setBusy(false);
    }
  }

  async function changeSafeCategory(
    categoryId: string,
  ) {
    setBusy(true);
    setError('');

    try {
      await setSafeToSpendCategory(categoryId);
    } catch {
      setError(t('unexpectedError'));
    } finally {
      setBusy(false);
    }
  }

  if (!data?.settings) {
    return <LoadingState />;
  }

  return (
    <>
      <PageHeader
        title={t('settings')}
        onBack={onBack}
      />

      {error && (
        <Alert type="error">{error}</Alert>
      )}

      <Card>
        <CardHeader
          title={t('language')}
          action={<Globe size={21} />}
        />

        <div className="mf-language-options">
          <button
            type="button"
            disabled={busy}
            aria-pressed={language === 'az'}
            className={[
              'mf-language-option',
              language === 'az'
                ? 'mf-language-option--active'
                : '',
            ].join(' ')}
            onClick={() => {
              void changeLanguage('az');
            }}
          >
            <span>AZ</span>
            Azərbaycan dili
          </button>

          <button
            type="button"
            disabled={busy}
            aria-pressed={language === 'en'}
            className={[
              'mf-language-option',
              language === 'en'
                ? 'mf-language-option--active'
                : '',
            ].join(' ')}
            onClick={() => {
              void changeLanguage('en');
            }}
          >
            <span>EN</span>
            English
          </button>
        </div>
      </Card>

      <Card>
        <div className="mf-settings-row">
          <Euro size={22} />

          <span className="mf-grow">
            {t('currency')}
          </span>

          <strong>EUR (€)</strong>
        </div>

        <hr className="mf-divider" />

        <div className="mf-settings-row">
          <Sun size={22} />

          <span className="mf-grow">
            {t('theme')}
          </span>

          <strong>{t('light')}</strong>
        </div>
      </Card>

      <Card>
        <Select
          label={t('safeToSpendCategory')}
          value={
            data.settings.safeToSpendCategoryId
            ?? ''
          }
          placeholder={t('selectCategory')}
          disabled={busy}
          options={data.categories.map(
            category => ({
              value: category.id,
              label: getCategoryName(
                category,
                language,
              ),
            }),
          )}
          onChange={event => {
            if (event.target.value) {
              void changeSafeCategory(
                event.target.value,
              );
            }
          }}
        />
      </Card>

      <Card padding="none">
        <button
          type="button"
          className="mf-menu-item"
          onClick={() => {
            onNavigate('backupRestore');
          }}
        >
          <span className="mf-menu-icon">
            <Database size={22} />
          </span>

          <span className="mf-menu-label">
            {t('backupRestore')}
          </span>

          <ChevronRight size={19} />
        </button>
      </Card>

      <Card>
        <CardHeader
          title="MyFinance"
          action={
            <ShieldCheck
              size={24}
              color="#478565"
            />
          }
        />

        <div className="mf-stack">
          <div className="mf-row-between">
            <span>{t('appVersion')}</span>
            <strong>{app.version}</strong>
          </div>

          <div className="mf-row-between">
            <span>{t('storage')}</span>
            <strong>IndexedDB</strong>
          </div>

          <div className="mf-row-between">
            <span>{t('currency')}</span>
            <strong>EUR</strong>
          </div>

          <hr className="mf-divider" />

          <p className="mf-muted-label">
            {t('localStorage')}
          </p>
        </div>
      </Card>
    </>
  );
}
