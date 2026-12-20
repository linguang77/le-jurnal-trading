'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LANGUAGE,
  DICTIONARIES,
  EN_DICTIONARY,
  hasFullTranslation,
  isLanguageCode,
  type LanguageCode,
  type TranslationKey,
} from './dictionaries';

export const LANGUAGE_STORAGE_KEY = 'lejurnal_language';

export interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (key: TranslationKey) => string;
  /** True when the selected language has no complete dictionary (English is shown). */
  isFallback: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLanguage(): LanguageCode {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE;
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return stored !== null && isLanguageCode(stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Server and first client render agree on the default to avoid hydration drift.
  const [language, setLanguageState] = useState<LanguageCode>(DEFAULT_LANGUAGE);

  useEffect(() => {
    const stored = readStoredLanguage();
    if (stored !== language) setLanguageState(stored);
    // Only read once on mount; later changes go through setLanguage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      document.documentElement.lang = language;
    } catch {
      /* non-DOM environment — ignore */
    }
  }, [language]);

  const setLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      /* storage unavailable — keep in-memory selection */
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey): string =>
      DICTIONARIES[language]?.[key] ?? EN_DICTIONARY[key] ?? key,
    [language],
  );

  const isFallback = !hasFullTranslation(language);

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t, isFallback }),
    [language, setLanguage, t, isFallback],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
