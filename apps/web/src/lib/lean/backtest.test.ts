import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listBacktests, parseLeanNumber } from './backtest';

const originalDir = process.env.LEAN_RESULTS_DIR;
let dir: string;

const summary = {
  statistics: {
    'Start Equity': '100000',
    'End Equity': '101655.30',
    'Net Profit': '1.655%',
    Drawdown: '2.200%',
    'Sharpe Ratio': '8.472',
    'Total Orders': '3',
    'Win Rate': '0%',
    'Total Fees': '$10.32',
  },
  state: { Status: 'Completed', StartTime: '2026-12-01T13:00:00Z', EndTime: '2026-12-01T13:01:00Z' },
};

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lean-results-'));
  process.env.LEAN_RESULTS_DIR = dir;
  await fs.writeFile(path.join(dir, 'BasicTemplateFrameworkAlgorithm-summary.json'), JSON.stringify(summary));
  await fs.writeFile(path.join(dir, 'broken-summary.json'), '{not json');
  await fs.writeFile(path.join(dir, 'unrelated.json'), '{}');
});

afterEach(async () => {
  if (originalDir === undefined) delete process.env.LEAN_RESULTS_DIR;
  else process.env.LEAN_RESULTS_DIR = originalDir;
  await fs.rm(dir, { recursive: true, force: true });
});

describe('parseLeanNumber', () => {
  it('parses LEAN formatted statistics', () => {
    expect(parseLeanNumber('1.655%')).toBe(1.655);
    expect(parseLeanNumber('$10.32')).toBe(10.32);
    expect(parseLeanNumber('-1.01%')).toBe(-1.01);
  });

  it('returns null for missing or non numeric values', () => {
    expect(parseLeanNumber(undefined)).toBeNull();
    expect(parseLeanNumber('')).toBeNull();
    expect(parseLeanNumber('SPY')).toBeNull();
  });
});

describe('listBacktests', () => {
  it('reads genuine artifacts and skips corrupt/unrelated files', async () => {
    const result = await listBacktests();
    expect(result.runs).toHaveLength(1);
    const run = result.runs[0];
    expect(run?.algorithm).toBe('BasicTemplateFrameworkAlgorithm');
    expect(run?.endEquity).toBe(101655.3);
    expect(run?.netProfitPercent).toBe(1.655);
    expect(run?.totalOrders).toBe(3);
    expect(run?.status).toBe('Completed');
  });

  it('reports an empty list for an unavailable directory', async () => {
    process.env.LEAN_RESULTS_DIR = path.join(dir, 'does-not-exist');
    const result = await listBacktests();
    expect(result.runs).toEqual([]);
    expect(result.engineAvailable).toBe(false);
  });
});
