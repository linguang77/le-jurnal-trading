'use client';

import { Globe } from 'lucide-react';
import { isLanguageCode, LANGUAGES, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function LanguageSwitcher({ className }: { className?: string }) {
  const { language, setLanguage, t, isFallback } = useI18n();

  // Indonesian and English are always first; every other language follows.
  const priorityLanguages = LANGUAGES.filter((item) => item.code === 'id' || item.code === 'en');
  const otherLanguages = LANGUAGES.filter((item) => item.code !== 'id' && item.code !== 'en');

  const title = isFallback ? t('common.translationInProgress') : t('common.selectLanguage');

  return (
    <div className={cn('flex items-center gap-1.5', className)} title={title}>
      <Globe className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
      <select
        value={language}
        onChange={(event) => {
          const next = event.target.value;
          if (isLanguageCode(next)) setLanguage(next);
        }}
        aria-label={t('common.selectLanguage')}
        className="focus-ring h-8 max-w-[112px] rounded-lg border border-border bg-secondary/60 px-1.5 text-[11px] text-foreground outline-none transition-colors hover:border-accent/30 sm:max-w-[150px] sm:px-2"
      >
        <optgroup label={t('common.priorityLanguages')}>
          {priorityLanguages.map((item) => (
            <option key={item.code} value={item.code}>{item.nativeName}</option>
          ))}
        </optgroup>
        <optgroup label={t('common.otherLanguages')}>
          {otherLanguages.map((item) => (
            <option key={item.code} value={item.code}>{item.nativeName}</option>
          ))}
        </optgroup>
      </select>
      {isFallback && (
        <span
          className="rounded border border-border px-1 py-px text-[9px] font-bold tracking-wide text-muted"
          title={title}
        >
          EN
        </span>
      )}
    </div>
  );
}

export default LanguageSwitcher;
