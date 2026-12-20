import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Server-only bridge to the locally cloned QuantConnect/LEAN engine.
 *
 * It reads the real JSON artifacts produced by the launcher and can start the
 * launcher with the configuration that is already present in bin/Debug. No P&L
 * is recalculated here: every number shown in the UI comes from LEAN itself.
 */

const SUMMARY_FILE = /^([A-Za-z0-9_.-]+)-summary\.json$/;
const safeName = /^[A-Za-z0-9_.-]{1,120}$/;

const leanStateSchema = z.object({
  StartTime: z.string().optional(),
  EndTime: z.string().optional(),
  Status: z.string().optional(),
  RuntimeError: z.string().optional(),
  OrderCount: z.string().optional(),
  LogCount: z.string().optional(),
});

const leanSummarySchema = z.object({
  statistics: z.record(z.string()).default({}),
  runtimeStatistics: z.record(z.string()).default({}),
  state: leanStateSchema.default({}),
});

export interface LeanRunSummary {
  algorithm: string;
  fileName: string;
  modifiedAt: string;
  status: string;
  startTime: string | null;
  endTime: string | null;
  startEquity: number | null;
  endEquity: number | null;
  netProfitPercent: number | null;
  drawdownPercent: number | null;
  sharpeRatio: number | null;
  totalOrders: number | null;
  winRatePercent: number | null;
  totalFees: number | null;
  statistics: Record<string, string>;
}

export interface LeanRunResult {
  runs: LeanRunSummary[];
  resultsDirectory: string;
  configuredAlgorithm: string | null;
  engineAvailable: boolean;
}

function resultsDirectory(): string {
  const configured = process.env.LEAN_RESULTS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), '../../Lean/Launcher/bin/Debug');
}

function dotnetPath(dir: string): string {
  const configured = process.env.LEAN_DOTNET_PATH?.trim();
  if (configured) return path.resolve(configured);
  // Debug -> bin -> Launcher -> Lean -> workspace root
  return path.resolve(dir, '../../../../.dotnet/dotnet.exe');
}

/** Parses the human-formatted statistics emitted by LEAN ("1.655%", "$10.32"). */
export function parseLeanNumber(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^0-9.\-]/g, '');
  if (!cleaned || cleaned === '-') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function toSummary(algorithm: string, fileName: string, modifiedAt: string, raw: unknown): LeanRunSummary | null {
  const parsed = leanSummarySchema.safeParse(raw);
  if (!parsed.success) return null;
  const { statistics, state } = parsed.data;
  return {
    algorithm,
    fileName,
    modifiedAt,
    status: state.Status ?? 'Unknown',
    startTime: state.StartTime ?? null,
    endTime: state.EndTime ?? null,
    startEquity: parseLeanNumber(statistics['Start Equity']),
    endEquity: parseLeanNumber(statistics['End Equity']),
    netProfitPercent: parseLeanNumber(statistics['Net Profit']),
    drawdownPercent: parseLeanNumber(statistics['Drawdown']),
    sharpeRatio: parseLeanNumber(statistics['Sharpe Ratio']),
    totalOrders: parseLeanNumber(statistics['Total Orders']),
    winRatePercent: parseLeanNumber(statistics['Win Rate']),
    totalFees: parseLeanNumber(statistics['Total Fees']),
    statistics,
  };
}

async function readConfiguredAlgorithm(dir: string): Promise<string | null> {
  try {
    const content = await fs.readFile(path.join(dir, 'config.json'), 'utf8');
    const match = /"algorithm-type-name"\s*:\s*"([A-Za-z0-9_]+)"/.exec(content);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function listBacktests(): Promise<LeanRunResult> {
  const dir = resultsDirectory();
  let files: string[] = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    return { runs: [], resultsDirectory: dir, configuredAlgorithm: null, engineAvailable: false };
  }

  const summaries: LeanRunSummary[] = [];
  for (const file of files) {
    const match = SUMMARY_FILE.exec(file);
    if (!match?.[1]) continue;
    const fullPath = path.join(dir, file);
    // Defence in depth: never follow a path outside the results directory.
    if (path.dirname(fullPath) !== dir) continue;
    try {
      const stat = await fs.stat(fullPath);
      if (!stat.isFile()) continue;
      const raw: unknown = JSON.parse(await fs.readFile(fullPath, 'utf8'));
      const summary = toSummary(match[1], file, stat.mtime.toISOString(), raw);
      if (summary) summaries.push(summary);
    } catch {
      // A corrupt artifact is skipped rather than fabricated.
      continue;
    }
  }

  summaries.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  const [configuredAlgorithm] = await Promise.all([readConfiguredAlgorithm(dir)]);
  const engineAvailable = await fs
    .access(dotnetPath(dir))
    .then(() => true)
    .catch(() => false);

  return { runs: summaries, resultsDirectory: dir, configuredAlgorithm, engineAvailable };
}

let activeRun: Promise<LeanRunSummary> | null = null;

/**
 * Starts the launcher with the existing config.json and returns the artifact it
 * produced. Only the fixed launcher DLL is executed — no caller supplied path or
 * command is ever passed to the child process.
 */
export function runConfiguredBacktest(): Promise<LeanRunSummary> {
  if (activeRun) return activeRun;
  activeRun = executeRun().finally(() => {
    activeRun = null;
  });
  return activeRun;
}

async function executeRun(): Promise<LeanRunSummary> {
  const dir = resultsDirectory();
  const executable = dotnetPath(dir);
  const before = await listBacktests();
  const beforeTimes = new Map(before.runs.map((run) => [run.fileName, run.modifiedAt]));

  let output = '';
  await new Promise<void>((resolve, reject) => {
    const child = spawn(executable, ['QuantConnect.Lean.Launcher.dll'], {
      cwd: dir,
      windowsHide: true,
      env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' },
    });
    const collect = (chunk: Buffer | string) => {
      const text = String(chunk);
      output = output.length > 200_000 ? output : output + text;
    };
    child.stdout?.on('data', collect);
    child.stderr?.on('data', collect);
    const timer = setTimeout(() => child.kill(), 180_000);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`LEAN exited with code ${code}: ${output.slice(-400)}`));
    });
  });

  const after = await listBacktests();
  const updated = after.runs.find((run) => beforeTimes.get(run.fileName) !== run.modifiedAt);
  if (!updated) throw new Error('LEAN finished but produced no summary artifact');
  return updated;
}
