
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
} from 'react';

import type { ReactNode } from 'react';

import { useLiveQuery } from 'dexie-react-hooks';

import { db } from '../db/database';

import type { Language } from '../db/types';

import {
  setLanguage as saveLanguage,
} from '../services/settings';

import {
  translate,
} from './translations';

import type {
  TranslationKey,
} from './translations';

export interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
  t: (key: TranslationKey) => string;
  ready: boolean;
}

export const LanguageContext =
  createContext<LanguageContextValue | undefined>(
    undefined,
  );

interface LanguageProviderProps {
  children: ReactNode;
}

export function LanguageProvider({
  children,
}: LanguageProviderProps) {
  const settings = useLiveQuery(
    () => db.settings.get('settings'),
    [],
  );

  const language: Language =
    settings?.language ?? 'az';

  const ready = settings !== undefined;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback(
    async (newLanguage: Language) => {
      await saveLanguage(newLanguage);
    },
    [],
  );

  const t = useCallback(
    (key: TranslationKey): string => {
      return translate(language, key);
    },
    [language],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      ready,
    }),
    [
      language,
      setLanguage,
      t,
      ready,
    ],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
