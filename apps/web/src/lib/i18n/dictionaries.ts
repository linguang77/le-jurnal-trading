/**
 * Translation catalogue for LE JURNAL TRADING.
 *
 * Honest translation policy:
 * - Indonesian (`id`) and English (`en`) are fully translated.
 * - Every other language in `LANGUAGES` is selectable, but its dictionary is
 *   intentionally absent: the UI falls back to English and reports
 *   `isFallback: true` so it can say that translation is still in progress.
 *   We do not machine-generate "full" translations for languages we cannot
 *   verify. See README.md for how to contribute a real translation.
 */

export type TranslationKey =
  | 'nav.overview'
  | 'nav.dashboard'
  | 'nav.tradingJournal'
  | 'nav.tradeHistory'
  | 'nav.calendar'
  | 'nav.analytics'
  | 'nav.performance'
  | 'nav.aiCoach'
  | 'nav.risk'
  | 'nav.rules'
  | 'nav.connect'
  | 'nav.tradingview'
  | 'nav.mt4'
  | 'nav.mt5'
  | 'nav.excelImport'
  | 'nav.gallery'
  | 'nav.reports'
  | 'nav.settings'
  | 'nav.ebook'
  | 'nav.news'
  | 'common.addTrade'
  | 'common.save'
  | 'common.cancel'
  | 'common.search'
  | 'common.loading'
  | 'common.selectLanguage'
  | 'common.translationInProgress'
  | 'common.priorityLanguages'
  | 'common.otherLanguages'
  | 'common.goodMorning'
  | 'common.goodAfternoon'
  | 'common.goodEvening'
  | 'common.searchTrades'
  | 'common.signedOut'
  | 'common.demoData'
  | 'common.accessingJournal'
  | 'group.overview'
  | 'group.journal'
  | 'group.intelligence'
  | 'group.integrations'
  | 'group.workspace'
  | 'group.information'
  | 'page.overview'
  | 'page.dashboard'
  | 'page.news'
  | 'page.ebook'
  | 'page.journal'
  | 'form.instrument'
  | 'form.side'
  | 'form.entryDate'
  | 'form.entryTime'
  | 'form.exitDate'
  | 'form.exitTime'
  | 'form.entryPrice'
  | 'form.exitPrice'
  | 'form.stopLoss'
  | 'form.takeProfit'
  | 'form.lotSize'
  | 'form.strategy'
  | 'form.status'
  | 'form.advanced'
  | 'form.advancedHint'
  | 'form.hideAdvanced'
  | 'form.showAdvanced'
  | 'form.createTrade'
  | 'form.saveChanges';

export type Dictionary = Record<TranslationKey, string>;

/** English is the canonical fallback for every untranslated language. */
export const EN_DICTIONARY: Dictionary = {
  'nav.overview': 'Overview',
  'nav.dashboard': 'Dashboard',
  'nav.tradingJournal': 'Trading Journal',
  'nav.tradeHistory': 'Trade History',
  'nav.calendar': 'Trading Calendar',
  'nav.analytics': 'Analytics',
  'nav.performance': 'Performance',
  'nav.aiCoach': 'AI Trading Coach',
  'nav.risk': 'Risk Management',
  'nav.rules': 'Trading Rules',
  'nav.connect': 'Connect',
  'nav.tradingview': 'TradingView',
  'nav.mt4': 'MT4 Integration',
  'nav.mt5': 'MT5 Integration',
  'nav.excelImport': 'Excel Import',
  'nav.gallery': 'Screenshot Gallery',
  'nav.reports': 'Reports',
  'nav.settings': 'Settings',
  'nav.ebook': 'E-BOOK',
  'nav.news': 'News',
  'common.addTrade': 'Add Trade',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.search': 'Search',
  'common.loading': 'Loading…',
  'common.selectLanguage': 'Select language',
  'common.translationInProgress': 'Translation in progress — showing English',
  'common.priorityLanguages': 'Priority languages',
  'common.otherLanguages': 'Other languages',
  'common.goodMorning': 'Good morning',
  'common.goodAfternoon': 'Good afternoon',
  'common.goodEvening': 'Good evening',
  'common.searchTrades': 'Search trades…',
  'common.signedOut': 'Signed out',
  'common.demoData': 'DEMO DATA',
  'common.accessingJournal': 'Accessing your journal…',
  'group.overview': 'Overview',
  'group.journal': 'Journal',
  'group.intelligence': 'Intelligence',
  'group.integrations': 'Integrations',
  'group.workspace': 'Workspace',
  'group.information': 'Information',
  'page.overview': 'Overview',
  'page.dashboard': 'Performance Overview',
  'page.news': 'News & Economic Calendar',
  'page.ebook': 'Ebook Library',
  'page.journal': 'Add Trade',
  'form.instrument': 'Instrument',
  'form.side': 'Position',
  'form.entryDate': 'Entry date',
  'form.entryTime': 'Entry time',
  'form.exitDate': 'Exit date',
  'form.exitTime': 'Exit time',
  'form.entryPrice': 'Entry price',
  'form.exitPrice': 'Exit price',
  'form.stopLoss': 'Stop loss',
  'form.takeProfit': 'Take profit',
  'form.lotSize': 'Lot size',
  'form.strategy': 'Strategy',
  'form.status': 'Status',
  'form.advanced': 'Advanced fields',
  'form.advancedHint': 'Fill in the main fields only. Advanced fields are still saved even when hidden.',
  'form.hideAdvanced': 'Hide advanced fields',
  'form.showAdvanced': 'Show advanced fields',
  'form.createTrade': 'Create trade',
  'form.saveChanges': 'Save changes',
};

/** Default language. `Record` keeps this dictionary complete at compile time. */
export const ID_DICTIONARY: Dictionary = {
  'nav.overview': 'Ringkasan',
  'nav.dashboard': 'Dasbor',
  'nav.tradingJournal': 'Jurnal Trading',
  'nav.tradeHistory': 'Riwayat Trade',
  'nav.calendar': 'Kalender Trading',
  'nav.analytics': 'Analitik',
  'nav.performance': 'Kinerja',
  'nav.aiCoach': 'Pelatih Trading AI',
  'nav.risk': 'Manajemen Risiko',
  'nav.rules': 'Aturan Trading',
  'nav.connect': 'Hubungkan',
  'nav.tradingview': 'TradingView',
  'nav.mt4': 'Integrasi MT4',
  'nav.mt5': 'Integrasi MT5',
  'nav.excelImport': 'Impor Excel',
  'nav.gallery': 'Galeri Screenshot',
  'nav.reports': 'Laporan',
  'nav.settings': 'Pengaturan',
  'nav.ebook': 'E-BOOK',
  'nav.news': 'Berita',
  'common.addTrade': 'Tambah Trade',
  'common.save': 'Simpan',
  'common.cancel': 'Batal',
  'common.search': 'Cari',
  'common.loading': 'Memuat…',
  'common.selectLanguage': 'Pilih bahasa',
  'common.translationInProgress': 'Terjemahan sedang dikerjakan — saat ini menampilkan bahasa Inggris',
  'common.priorityLanguages': 'Bahasa utama',
  'common.otherLanguages': 'Bahasa lainnya',
  'common.goodMorning': 'Selamat pagi',
  'common.goodAfternoon': 'Selamat siang',
  'common.goodEvening': 'Selamat malam',
  'common.searchTrades': 'Cari trade…',
  'common.signedOut': 'Berhasil keluar',
  'common.demoData': 'DATA DEMO',
  'common.accessingJournal': 'Mengakses jurnal…',
  'group.overview': 'Ringkasan',
  'group.journal': 'Jurnal',
  'group.intelligence': 'Inteligensi',
  'group.integrations': 'Integrasi',
  'group.workspace': 'Ruang Kerja',
  'group.information': 'Informasi',
  'page.overview': 'Ringkasan',
  'page.dashboard': 'Ringkasan Kinerja',
  'page.news': 'Berita & Kalender Ekonomi',
  'page.ebook': 'Perpustakaan E-BOOK',
  'page.journal': 'Tambah Transaksi',
  'form.instrument': 'Instrumen',
  'form.side': 'Posisi',
  'form.entryDate': 'Tanggal entry',
  'form.entryTime': 'Jam entry',
  'form.exitDate': 'Tanggal exit',
  'form.exitTime': 'Jam exit',
  'form.entryPrice': 'Harga entry',
  'form.exitPrice': 'Harga exit',
  'form.stopLoss': 'Stop loss',
  'form.takeProfit': 'Take profit',
  'form.lotSize': 'Ukuran lot',
  'form.strategy': 'Strategi',
  'form.status': 'Status',
  'form.advanced': 'Field lanjutan',
  'form.advancedHint': 'Isi field utama saja. Field lanjutan tetap tersimpan walau disembunyikan.',
  'form.hideAdvanced': 'Sembunyikan field lanjutan',
  'form.showAdvanced': 'Tampilkan field lanjutan',
  'form.createTrade': 'Buat trade',
  'form.saveChanges': 'Simpan perubahan',
};

interface LanguageMetadata {
  readonly code: string;
  /** Hand-curated native name, used when Intl.DisplayNames is unavailable. */
  readonly nativeName: string;
  /** Hand-curated English name, used when Intl.DisplayNames is unavailable. */
  readonly englishName: string;
}

/** Curated list: Indonesian and English are prioritised in `LANGUAGES`. */
const LANGUAGE_METADATA = [
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian' },
  { code: 'en', nativeName: 'English', englishName: 'English' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic' },
  { code: 'af', nativeName: 'Afrikaans', englishName: 'Afrikaans' },
  { code: 'am', nativeName: 'አማርኛ', englishName: 'Amharic' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali' },
  { code: 'bg', nativeName: 'Български', englishName: 'Bulgarian' },
  { code: 'bs', nativeName: 'Bosanski', englishName: 'Bosnian' },
  { code: 'ca', nativeName: 'Català', englishName: 'Catalan' },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech' },
  { code: 'cy', nativeName: 'Cymraeg', englishName: 'Welsh' },
  { code: 'da', nativeName: 'Dansk', englishName: 'Danish' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'et', nativeName: 'Eesti', englishName: 'Estonian' },
  { code: 'eu', nativeName: 'Euskara', englishName: 'Basque' },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian' },
  { code: 'fi', nativeName: 'Suomi', englishName: 'Finnish' },
  { code: 'fil', nativeName: 'Filipino', englishName: 'Filipino' },
  { code: 'fr', nativeName: 'Français', englishName: 'French' },
  { code: 'gl', nativeName: 'Galego', englishName: 'Galician' },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi' },
  { code: 'hr', nativeName: 'Hrvatski', englishName: 'Croatian' },
  { code: 'hu', nativeName: 'Magyar', englishName: 'Hungarian' },
  { code: 'is', nativeName: 'Íslenska', englishName: 'Icelandic' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ka', nativeName: 'ქართული', englishName: 'Georgian' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean' },
  { code: 'lt', nativeName: 'Lietuvių', englishName: 'Lithuanian' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch' },
  { code: 'no', nativeName: 'Norsk', englishName: 'Norwegian' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese' },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian' },
  { code: 'sk', nativeName: 'Slovenčina', englishName: 'Slovak' },
  { code: 'sl', nativeName: 'Slovenščina', englishName: 'Slovenian' },
  { code: 'sq', nativeName: 'Shqip', englishName: 'Albanian' },
  { code: 'sr', nativeName: 'Српски', englishName: 'Serbian' },
  { code: 'sv', nativeName: 'Svenska', englishName: 'Swedish' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese' },
] as const satisfies readonly LanguageMetadata[];

export type LanguageCode = (typeof LANGUAGE_METADATA)[number]['code'];

export interface Language {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
}

export const DEFAULT_LANGUAGE: LanguageCode = 'id';

/** Only these codes have a real, reviewed dictionary. */
export const FULL_TRANSLATION_CODES: readonly LanguageCode[] = ['id', 'en'];

/** Dictionaries are deliberately sparse; absence means "English fallback". */
export const DICTIONARIES: Readonly<Partial<Record<LanguageCode, Dictionary>>> = {
  id: ID_DICTIONARY,
  en: EN_DICTIONARY,
};

function displayName(locale: string, code: string): string | undefined {
  try {
    const formatter = new Intl.DisplayNames([locale], { type: 'language', fallback: 'none' });
    const name = formatter.of(code);
    return name && name.trim() ? name : undefined;
  } catch {
    return undefined;
  }
}

function priority(code: LanguageCode): number {
  if (code === 'id') return 0;
  if (code === 'en') return 1;
  return 2;
}

/** Indonesian first, English second, then every other curated language. */
export const LANGUAGES: readonly Language[] = [...LANGUAGE_METADATA]
  .sort((a, b) => priority(a.code) - priority(b.code))
  .map((meta) => ({
    code: meta.code,
    nativeName: displayName(meta.code, meta.code) ?? meta.nativeName,
    englishName: displayName('en', meta.code) ?? meta.englishName,
  }));

const LANGUAGE_CODE_SET: ReadonlySet<string> = new Set<string>(LANGUAGES.map((language) => language.code));

export function isLanguageCode(value: string): value is LanguageCode {
  return LANGUAGE_CODE_SET.has(value);
}

export function getLanguage(code: LanguageCode): Language | undefined {
  return LANGUAGES.find((language) => language.code === code);
}

export function hasFullTranslation(code: LanguageCode): boolean {
  return Object.prototype.hasOwnProperty.call(DICTIONARIES, code);
}

/** Exposed for transparency: these languages are selectable but not yet translated. */
export const FALLBACK_LANGUAGE_CODES: readonly LanguageCode[] = LANGUAGES
  .filter((language) => !hasFullTranslation(language.code))
  .map((language) => language.code);
