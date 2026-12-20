'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { useData } from '@/lib/data/data-provider';
import {
  buildPreview,
  downloadTemplate,
  exportPreviewCsv,
  getHeaders,
  guessMapping,
  previewToTradeInput,
  readWorkbook,
  type ColumnMapping,
  type ParsedWorkbook,
} from '@/lib/import/processor';
import { COLUMNS } from '@/lib/import/columns';

const ACCEPTED = '.xlsx,.xls,.csv';

export default function ImportPage() {
  const { trades, account, saveTrade } = useData();
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [sheetName, setSheetName] = useState('');
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const rows = useMemo(() => workbook?.sheets[sheetName] ?? [], [workbook, sheetName]);
  const headers = useMemo(() => getHeaders(rows), [rows]);
  const { previews, mapped } = useMemo(
    () => (rows.length && Object.keys(mapping).length ? buildPreview(rows, mapping, trades) : { previews: [], mapped: [] }),
    [rows, mapping, trades],
  );
  const validCount = previews.filter((p) => p.valid && !p.isDuplicate).length;
  const invalidCount = previews.filter((p) => !p.valid).length;
  const duplicateCount = previews.filter((p) => p.isDuplicate).length;

  async function handleFile(file: File) {
    try {
      const parsed = await readWorkbook(file);
      setWorkbook(parsed);
      setSheetName(parsed.sheetNames[0] ?? '');
      setFileName(file.name);
      const first = parsed.sheets[parsed.sheetNames[0] ?? ''] ?? [];
      setMapping(guessMapping(getHeaders(first)));
      setSummary(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read file');
    }
  }

  async function handleImport() {
    if (!account) return;
    if (!window.confirm(`Import ${validCount} valid rows? Invalid and duplicate rows will be skipped and reported.`)) return;
    setImporting(true);
    let imported = 0;
    let failed = 0;
    try {
      for (let i = 0; i < previews.length; i += 1) {
        const preview = previews[i];
        if (!preview?.valid || preview.isDuplicate) continue;
        try {
          await saveTrade(previewToTradeInput(mapped[i] ?? {}, account.id));
          imported += 1;
        } catch {
          failed += 1;
        }
      }
      setSummary(`${imported} trades imported successfully${failed ? `, ${failed} failed` : ''}. ${invalidCount} invalid and ${duplicateCount} duplicate rows were skipped.`);
      toast.success('Import complete');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Import Trades</h2>
          <p className="text-xs text-muted">Upload · map columns · preview · validate · confirm. Invalid rows are never silently discarded.</p>
        </div>
        <Button variant="outline" size="sm" onClick={downloadTemplate}><Download className="h-3.5 w-3.5" /> Excel template</Button>
      </div>

      <Card>
        <CardHeader><CardTitle>Step 1 — Upload file</CardTitle></CardHeader>
        <CardContent>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border p-8 text-center hover:border-accent">
            <FileSpreadsheet className="h-8 w-8 text-accent" />
            <span className="text-sm font-medium">{fileName || 'Choose an XLSX, XLS or CSV file'}</span>
            <span className="text-xs text-muted">Maximum 10 MB · first row must contain headers</span>
            <input
              type="file"
              accept={ACCEPTED}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 10 * 1024 * 1024) { toast.error('File is larger than 10 MB'); return; }
                void handleFile(file);
              }}
            />
          </label>
        </CardContent>
      </Card>

      {workbook && (
        <>
          <Card>
            <CardHeader><CardTitle>Step 2 — Select worksheet</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Select value={sheetName} onChange={(e) => {
                setSheetName(e.target.value);
                setMapping(guessMapping(getHeaders(workbook.sheets[e.target.value] ?? [])));
              }} className="w-64">
                {workbook.sheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
              <span className="text-xs text-muted">{rows.length} rows detected · {headers.length} columns</span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Step 3 — Map columns</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COLUMNS.map((col) => (
                <div key={col.key} className="space-y-1">
                  <label className="text-xs text-muted">{col.label} {col.required && <span className="text-loss">*</span>}</label>
                  <Select value={mapping[col.key] === undefined ? '' : String(mapping[col.key])} onChange={(e) => setMapping((m) => ({ ...m, [col.key]: e.target.value === '' ? undefined : Number(e.target.value) }))}>
                    <option value="">— not mapped —</option>
                    {headers.map((h, i) => <option key={`${h}-${i}`} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </Select>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Step 4 — Preview &amp; validation</CardTitle>
                <p className="mt-1 text-xs text-muted">{validCount} valid · {invalidCount} invalid · {duplicateCount} duplicates</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => {
                  const blob = new Blob([exportPreviewCsv(previews)], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url; a.download = 'tradelog-import-issues.csv'; a.click();
                  URL.revokeObjectURL(url);
                }}>Download issues</Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Row</TableHead><TableHead>Status</TableHead><TableHead>Instrument</TableHead><TableHead>Side</TableHead><TableHead>Entry</TableHead><TableHead>Price</TableHead><TableHead>Lot</TableHead><TableHead>Issues</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {previews.slice(0, 100).map((p) => (
                    <TableRow key={p.row}>
                      <TableCell className="text-xs">{p.row}</TableCell>
                      <TableCell>
                        {p.valid ? (p.isDuplicate ? <Badge variant="outline">duplicate</Badge> : <Badge variant="profit"><CheckCircle2 className="h-3 w-3" /> valid</Badge>) : <Badge variant="loss"><XCircle className="h-3 w-3" /> invalid</Badge>}
                      </TableCell>
                      <TableCell>{String(p.mapped.instrument ?? '')}</TableCell>
                      <TableCell>{String(p.mapped.side ?? '')}</TableCell>
                      <TableCell>{String(p.mapped.entryDate ?? '')}</TableCell>
                      <TableCell>{String(p.mapped.entryPrice ?? '')}</TableCell>
                      <TableCell>{String(p.mapped.lotSize ?? '')}</TableCell>
                      <TableCell className="max-w-[280px] text-xs text-loss">{p.errors.map((e) => e.message).join('; ')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {previews.length > 100 && <p className="mt-2 text-xs text-muted">Showing first 100 rows. All rows are validated and imported on confirmation.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Step 5 — Confirm import</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted">
                {validCount} rows will be imported. {invalidCount} invalid and {duplicateCount} duplicate rows will be skipped. Costs and R-multiples are recalculated by the engine on import.
              </p>
              <Button onClick={handleImport} disabled={importing || validCount === 0}><Upload className="h-4 w-4" /> {importing ? 'Importing…' : `Import ${validCount} trades`}</Button>
              {summary && <p className="rounded-md border border-profit/30 bg-profit/10 p-3 text-xs text-profit">{summary}</p>}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
