'use client';

import { useEffect, useState } from 'react';
import { Moon, RotateCcw, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { DEFAULT_INSTRUMENTS } from '@tradelog/trading-engine';
import { ACCOUNT_CURRENCIES, ACCOUNT_CURRENCY_LABELS } from '@tradelog/shared-types';
import { useData } from '@/lib/data/data-provider';
import { useAuth } from '@/lib/auth/auth-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';

export default function SettingsPage() {
  const { mode, account, rules, resetDemo, updateAccountCurrency } = useData();
  const { user } = useAuth();
  const [light, setLight] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('lejurnal_theme') ?? 'dark';
    setLight(saved === 'light');
  }, []);

  function setTheme(next: boolean) {
    setLight(next);
    localStorage.setItem('lejurnal_theme', next ? 'light' : 'dark');
    document.documentElement.classList.toggle('light', next);
    document.documentElement.classList.toggle('dark', !next);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Settings</h2>
        <p className="text-xs text-muted">Application preferences, environment and reference contract specifications.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div className="flex items-center gap-3">
                {light ? <Sun className="h-4 w-4 text-accent" /> : <Moon className="h-4 w-4 text-accent" />}
                <div>
                  <p className="text-sm font-medium">Light mode</p>
                  <p className="text-xs text-muted">Dark mode is the default professional theme.</p>
                </div>
              </div>
              <Switch checked={light} onCheckedChange={setTheme} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Environment</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-border/50 pb-2"><span className="text-muted">Data mode</span><Badge variant={mode === 'demo' ? 'accent' : 'profit'}>{mode.toUpperCase()}</Badge></div>
            <div className="flex justify-between border-b border-border/50 pb-2"><span className="text-muted">Signed in as</span><span>{user?.email}</span></div>
            <div className="border-b border-border/50 pb-3">
              <label htmlFor="account-currency" className="text-muted">Base currency</label>
              <select
                id="account-currency"
                value={account?.currency ?? 'USD'}
                disabled={!account}
                onChange={(event) => {
                  const currency = event.target.value;
                  void updateAccountCurrency(currency)
                    .then(() => toast.success(`Mata uang akun diubah ke ${currency}`))
                    .catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Gagal mengubah mata uang'));
                }}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-secondary/80 px-2 text-xs"
              >
                {ACCOUNT_CURRENCIES.map((code) => (
                  <option key={code} value={code}>{ACCOUNT_CURRENCY_LABELS[code]}</option>
                ))}
                {account && !(ACCOUNT_CURRENCIES as readonly string[]).includes(account.currency) && (
                  <option value={account.currency}>{account.currency} (existing)</option>
                )}
              </select>
              <p className="mt-1 text-[10px] leading-relaxed text-muted/70">
                Akun cent: harga chart dalam USD, saldo dan P&amp;L dalam sen (1 USD = 100 USC). Semua angka di jurnal mengikuti pilihan ini.
              </p>
            </div>
            <div className="flex justify-between border-b border-border/50 pb-2"><span className="text-muted">Account</span><span>{account?.name ?? '—'}</span></div>
            <div className="flex justify-between border-b border-border/50 pb-2"><span className="text-muted">Demo account flag</span><span>{account?.isDemo ? 'Yes — synthetic data' : 'No'}</span></div>
            <div className="flex justify-between"><span className="text-muted">Max risk per trade</span><span>{rules.maxRiskPerTradePercent}%</span></div>
            {mode === 'demo' && (
              <Button variant="outline" size="sm" className="mt-3" onClick={() => {
                if (!window.confirm('Reset demo data to the original sample dataset?')) return;
                resetDemo();
                toast.success('Demo data reset');
              }}><RotateCcw className="h-3.5 w-3.5" /> Reset demo data</Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reference instrument specifications</CardTitle>
          <p className="text-xs text-muted">Industry-default templates only. Verify with your broker and override per broker in the database. The engine never guesses a specification.</p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Symbol</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Contract size</TableHead><TableHead className="text-right">Pip</TableHead><TableHead className="text-right">Tick</TableHead><TableHead>Quote</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {DEFAULT_INSTRUMENTS.map((i) => (
                <TableRow key={i.symbol}>
                  <TableCell className="font-medium">{i.symbol}</TableCell>
                  <TableCell className="text-xs text-muted">{i.category}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.contractSize.toLocaleString()}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.pipSize}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.tickSize}</TableCell>
                  <TableCell>{i.quoteCurrency}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Connect real data</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs text-muted">
          <p>Copy <code className="rounded bg-secondary px-1 py-0.5">.env.example</code> to <code className="rounded bg-secondary px-1 py-0.5">.env.local</code>, set your Supabase URL and anon key, then set <code className="rounded bg-secondary px-1 py-0.5">NEXT_PUBLIC_DATA_MODE=supabase</code>.</p>
          <p>Apply <code className="rounded bg-secondary px-1 py-0.5">supabase/migrations/*.sql</code> and <code className="rounded bg-secondary px-1 py-0.5">supabase/seed.sql</code> in the Supabase SQL editor. Row Level Security scopes every table to the authenticated user.</p>
          <p>The service-role key is never referenced in frontend code. AI requests authenticate through SupabaseAuth and call the LLM only from the server route.</p>
        </CardContent>
      </Card>
    </div>
  );
}
