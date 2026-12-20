/** Freely selectable trading rules (checklist), separate from numeric risk limits. */

export interface TradingRuleTemplate {
  id: string;
  label: string;
  description: string;
  category: 'Risiko' | 'Setup' | 'Eksekusi' | 'Psikologi' | 'Admin';
}

export const TRADING_RULE_TEMPLATES: TradingRuleTemplate[] = [
  { id: 'risk-max-2', label: 'Risiko maksimal 2% per trade', description: 'Satu transaksi tidak boleh mengorbankan lebih dari 2% saldo.', category: 'Risiko' },
  { id: 'risk-daily-3', label: 'Stop harian setelah 3% loss', description: 'Hentikan trading hari itu bila rugi harian mencapai 3%.', category: 'Risiko' },
  { id: 'risk-total-open-6', label: 'Total risiko terbuka maksimal 6%', description: 'Jumlah risiko semua posisi terbuka dibatasi 6%.', category: 'Risiko' },
  { id: 'must-use-stop-loss', label: 'Wajib pasang stop loss', description: 'Tidak ada entry tanpa level stop loss yang jelas.', category: 'Risiko' },
  { id: 'rr-min-2', label: 'Minimum R:R 1:2', description: 'Target minimal dua kali jarak stop loss.', category: 'Setup' },
  { id: 'one-setup-per-day', label: 'Maksimal satu setup per hari', description: 'Batasi jumlah ide trading agar tidak overtrading.', category: 'Setup' },
  { id: 'no-news-window', label: 'Tidak trading menjelang berita high impact', description: 'Hindari entry 15 menit sebelum dan sesudah event high impact.', category: 'Setup' },
  { id: 'wait-confirmation', label: 'Tunggu konfirmasi candle', description: 'Entry hanya setelah candle konfirmasi, bukan saat harga menyentuh level.', category: 'Eksekusi' },
  { id: 'no-averaging-down', label: 'Dilarang averaging down', description: 'Tidak menambah posisi yang sedang rugi.', category: 'Eksekusi' },
  { id: 'no-revenge-trade', label: 'Tidak trading setelah loss beruntun', description: 'Ambil jeda setelah dua kekalahan berturut-turut.', category: 'Psikologi' },
  { id: 'journal-every-trade', label: 'Catat setiap transaksi', description: 'Semua transaksi wajib masuk jurnal dengan alasan entry.', category: 'Admin' },
  { id: 'screenshot-before-after', label: 'Screenshot sebelum & sesudah entry', description: 'Dokumentasikan chart sebagai bukti evalusi.', category: 'Admin' },
];

export interface TradingRulePreferences {
  selectedRuleIds: string[];
  customRules: string[];
}

export const DEFAULT_RULE_PREFERENCES: TradingRulePreferences = {
  selectedRuleIds: [],
  customRules: [],
};

export function normalizeRulePreferences(value: unknown): TradingRulePreferences {
  if (!value || typeof value !== 'object') return { ...DEFAULT_RULE_PREFERENCES };
  const raw = value as Record<string, unknown>;
  const validIds = new Set(TRADING_RULE_TEMPLATES.map((rule) => rule.id));
  return {
    selectedRuleIds: Array.isArray(raw.selectedRuleIds)
      ? raw.selectedRuleIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
      : [],
    customRules: Array.isArray(raw.customRules)
      ? raw.customRules.filter((rule): rule is string => typeof rule === 'string' && rule.trim().length > 0).map((rule) => rule.trim().slice(0, 200)).slice(0, 50)
      : [],
  };
}
