import React, { createContext, useContext, useEffect, useState } from 'react';
import { en, type TranslationKey } from './locales_en';
import { ta } from './locales_ta';
import { ml } from './locales_ml';
import { te } from './locales_te';
import { hi } from './locales_hi';
import type { LanguageCode } from '../types';
import { apiRequest } from '../services/api';

export const LANGUAGES: Array<{ code: LanguageCode; label: string; nativeName: string; locale: string }> = [
  { code: 'en', label: 'English', nativeName: 'English', locale: 'en-IN' },
  { code: 'ta', label: 'Tamil', nativeName: 'தமிழ்', locale: 'ta-IN' },
  { code: 'ml', label: 'Malayalam', nativeName: 'മലയാളം', locale: 'ml-IN' },
  { code: 'te', label: 'Telugu', nativeName: 'తెలుగు', locale: 'te-IN' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी', locale: 'hi-IN' },
];

const DICTIONARIES: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  ta,
  ml,
  te,
  hi,
};

type OverridesMap = Record<string, Partial<Record<LanguageCode, string>>>;

interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: TranslationKey) => string;
  formatDate: (isoDate?: string | null) => string;
  formatNumber: (num: number, opts?: Intl.NumberFormatOptions) => string;
  localeString: string;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: (k) => en[k],
  formatDate: (d) => d || '',
  formatNumber: (n) => String(n),
  localeString: 'en-IN',
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('cropguard_lang');
    if (saved === 'en' || saved === 'ta' || saved === 'ml' || saved === 'te' || saved === 'hi') {
      return saved;
    }
    return 'en';
  });

  const [overrides, setOverrides] = useState<OverridesMap>({});

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('cropguard_lang', language);
  }, [language]);

  useEffect(() => {
    apiRequest<OverridesMap>('/knowledge/translation-overrides')
      .then((data) => setOverrides(data || {}))
      .catch(() => {});
  }, []);

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('cropguard_lang', lang);
  };

  const localeString = LANGUAGES.find((l) => l.code === language)?.locale || 'en-IN';

  const t = (key: TranslationKey): string => {
    const ov = overrides[key]?.[language];
    if (ov && ov.trim()) return ov;
    return DICTIONARIES[language]?.[key] || en[key] || key;
  };

  const formatDate = (isoDate?: string | null): string => {
    if (!isoDate) return '-';
    const dt = new Date(isoDate);
    if (Number.isNaN(dt.getTime())) return isoDate;
    try {
      return new Intl.DateTimeFormat(localeString, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: isoDate.includes('T') ? '2-digit' : undefined,
        minute: isoDate.includes('T') ? '2-digit' : undefined,
      }).format(dt);
    } catch {
      return dt.toLocaleDateString();
    }
  };

  const formatNumber = (num: number, opts?: Intl.NumberFormatOptions): string => {
    try {
      return new Intl.NumberFormat(localeString, opts).format(num);
    } catch {
      return String(num);
    }
  };

  return React.createElement(
    I18nContext.Provider,
    { value: { language, setLanguage, t, formatDate, formatNumber, localeString } },
    children
  );
};

export const useI18n = () => useContext(I18nContext);
