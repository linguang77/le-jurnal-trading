# i18n (LE JURNAL TRADING)

## What is actually translated

- **Bahasa Indonesia (`id`)** and **English (`en`)** have complete, reviewed dictionaries in `dictionaries.ts`. Indonesian is the default.
- **52 other languages** are selectable so users can pick their preferred language name, but they are **not translated yet**. The UI deliberately falls back to English and shows `isFallback: true`, plus an "EN" badge and a tooltip: "Translation in progress — showing English" ("Terjemahan sedang dikerjakan — saat ini menampilkan bahasa Inggris" while the app is in Indonesian).
- No machine-generated full translations are shipped. We do not claim the other languages are translated.

## Adding a real translation

1. Add a complete `Dictionary` next to `ID_DICTIONARY` / `EN_DICTIONARY` in `dictionaries.ts`. TypeScript will reject missing or unknown keys.
2. Register it in `DICTIONARIES`, e.g. `fr: FR_DICTIONARY`. `hasFullTranslation('fr')` then returns `true`, the fallback badge disappears, and `t()` resolves from that dictionary.
3. Keep the translation human-reviewed; do not auto-translate placeholder strings.
4. If you add a new language code, add it to `LANGUAGE_METADATA` (with a native name and English name used when `Intl.DisplayNames` is unavailable).

`LANGUAGES` is built from the curated metadata with `Intl.DisplayNames` for native and English display names when the runtime supports it; the curated names are the offline fallback. Indonesian and English are always listed first.

## Usage

Wrap the app once in `I18nProvider`, then call `useI18n()`:

```tsx
const { language, setLanguage, t, isFallback } = useI18n();
t('nav.tradingJournal'); // "Jurnal Trading" (id) / "Trading Journal" (en/other)
```

`t()` never throws: it tries the active dictionary, then English, then returns the key itself. The chosen language is stored in `localStorage` under `lejurnal_language`; invalid stored values are ignored and reset to `id`. The provider also sets `document.documentElement.lang`.

### Integration (no existing files were edited by this module)

1. `apps/web/src/app/layout.tsx`: import `I18nProvider` from `@/lib/i18n` and wrap `<AuthProvider>` (or the `<body>` children) so every client component can use the context.
2. `apps/web/src/components/layout/topbar.tsx` (recommended): import `LanguageSwitcher` from `@/components/layout/language-switcher` and place `<LanguageSwitcher />` next to the search box / Add Trade button.
3. To actually localise visible strings, replace hard-coded labels in `sidebar.tsx`, `topbar.tsx`, and `trade-form.tsx` with `t('...')` from `useI18n()` using the keys in `dictionaries.ts`. This module only supplies the infrastructure and the switcher; it does not edit those files.

## Limitations

- The `<html lang>` attribute is server-rendered as `id` in `app/layout.tsx`. The provider updates it on the client after hydration; the inline script/SSR value cannot be changed without editing that file.
- A stored non-default language is applied in an effect, so there can be a brief Indonesian flash on first paint.
- Dates in the topbar use a fixed `en-US` formatter; localising date/number formatting needs a separate change in those components.
