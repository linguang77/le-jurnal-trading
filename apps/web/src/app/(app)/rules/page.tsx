'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  TRADING_RULE_TEMPLATES,
  type TradingRulePreferences,
} from '@tradelog/shared-types';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const CATEGORY_TONE: Record<string, 'accent' | 'profit' | 'warning' | 'loss' | 'default'> = {
  Risiko: 'loss',
  Setup: 'accent',
  Eksekusi: 'profit',
  Psikologi: 'warning',
  Admin: 'default',
};

export default function RulesPage() {
  const { rulePreferences, updateRulePreferences } = useData();
  const [draft, setDraft] = useState<TradingRulePreferences>({ selectedRuleIds: [], customRules: [] });
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft({
      selectedRuleIds: [...rulePreferences.selectedRuleIds],
      customRules: [...rulePreferences.customRules],
    });
  }, [rulePreferences]);

  function toggle(id: string) {
    setDraft((current) => ({
      ...current,
      selectedRuleIds: current.selectedRuleIds.includes(id)
        ? current.selectedRuleIds.filter((item) => item !== id)
        : [...current.selectedRuleIds, id],
    }));
  }

  function addCustom(event: FormEvent) {
    event.preventDefault();
    const value = custom.trim();
    if (!value) return;
    setDraft((current) => ({ ...current, customRules: [...current.customRules, value.slice(0, 200)] }));
    setCustom('');
  }

  async function save() {
    setSaving(true);
    try {
      await updateRulePreferences(draft);
      toast.success('Aturan trading disimpan');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan aturan');
    } finally {
      setSaving(false);
    }
  }

  const total = draft.selectedRuleIds.length + draft.customRules.length;

  return (
    <div className="jl-enter space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-5">
        <div>
          <p className="eyebrow">Aturan Trading</p>
          <h1 className="mt-2 text-[22px] font-semibold tracking-tight">Pilih aturan Anda sendiri</h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted">
            Centang aturan mana pun yang ingin Anda ikuti, atau tambahkan aturan sendiri. Tidak ada yang wajib — pilihan sepenuhnya bebas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="accent">{total} aturan dipilih</Badge>
          <Button disabled={saving} onClick={() => void save()}>
            <Save className="h-4 w-4" /> {saving ? 'Menyimpan…' : 'Simpan aturan'}
          </Button>
        </div>
      </header>

      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <CardTitle>Aturan siap pakai</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {TRADING_RULE_TEMPLATES.map((rule) => {
              const selected = draft.selectedRuleIds.includes(rule.id);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => toggle(rule.id)}
                  aria-pressed={selected}
                  className={cn(
                    'flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors',
                    selected
                      ? 'border-accent/50 bg-accent/10'
                      : 'border-border bg-surface/40 hover:border-accent/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant={CATEGORY_TONE[rule.category] ?? 'default'}>{rule.category}</Badge>
                    <span className={cn(
                      'grid h-5 w-5 shrink-0 place-items-center rounded border',
                      selected ? 'border-accent bg-accent text-[#14213D]' : 'border-border',
                    )}>
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </div>
                  <p className="text-[12px] font-semibold text-foreground">{rule.label}</p>
                  <p className="text-[10px] leading-relaxed text-muted">{rule.description}</p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Aturan buatan sendiri</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={addCustom} className="flex flex-wrap gap-2">
            <Input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              placeholder="Contoh: tidak entry sebelum harga konfirmasi di H1"
              className="min-w-[260px] flex-1"
              maxLength={200}
            />
            <Button type="submit" variant="outline" disabled={!custom.trim()}>
              <Plus className="h-4 w-4" /> Tambah aturan
            </Button>
          </form>
          <div className="mt-3 space-y-2">
            {draft.customRules.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted">Belum ada aturan buatan sendiri.</p>
            ) : (
              draft.customRules.map((item, index) => (
                <div key={`${index}-${item}`} className="flex items-start justify-between gap-2 rounded-lg border border-border bg-surface/40 px-3 py-2">
                  <div className="flex gap-2">
                    <span className="num text-[10px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                    <p className="text-[12px] text-foreground">{item}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft((current) => ({
                      ...current,
                      customRules: current.customRules.filter((_, i) => i !== index),
                    }))}
                    className="text-loss"
                    aria-label="Hapus aturan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
