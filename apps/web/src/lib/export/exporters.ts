'use client';

import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PerformanceSummary, PnlBucket, Trade } from '@tradelog/shared-types';
import { formatMoney, formatPercent, formatProfitFactor } from '@tradelog/ui';
import { dailyPnl, monthlyPnl } from '@tradelog/analytics';

function csvCell(value: unknown): string {
  const v = value == null ? '' : String(value);
  return `"${v.replace(/"/g, '""')}"`;
}

const TRADE_COLUMNS: Array<[string, (t: Trade) => unknown]> = [
  ['Trade ID', (t) => t.id],
  ['Instrument', (t) => t.instrument],
  ['Category', (t) => t.marketCategory],
  ['Side', (t) => t.side],
  ['Status', (t) => t.status],
  ['Entry At', (t) => t.entryAt],
  ['Exit At', (t) => t.exitAt],
  ['Entry Price', (t) => t.entryPrice],
  ['Exit Price', (t) => t.exitPrice],
  ['Stop Loss', (t) => t.stopLoss],
  ['Take Profit', (t) => t.takeProfit],
  ['Lot Size', (t) => t.lotSize],
  ['Gross P&L', (t) => t.grossPnl],
  ['Commission', (t) => t.commission],
  ['Swap', (t) => t.swap],
  ['Funding Fee', (t) => t.fundingFee],
  ['Net P&L', (t) => t.netPnl],
  ['Initial Risk', (t) => t.initialRisk],
  ['R Multiple', (t) => t.rMultiple],
  ['Strategy', (t) => t.strategy],
  ['Setup', (t) => t.setup],
  ['Session', (t) => t.session],
  ['Timeframe', (t) => t.timeframe],
  ['Market Condition', (t) => t.marketCondition],
  ['Emotional Condition', (t) => t.emotionalCondition],
  ['Mistakes', (t) => t.mistakes.join('; ')],
  ['Lessons Learned', (t) => t.lessonsLearned],
  ['Notes', (t) => t.notes],
];

export function exportTradesCsv(trades: readonly Trade[], filename = 'tradelog-trades.csv'): void {
  const header = TRADE_COLUMNS.map(([label]) => csvCell(label)).join(',');
  const lines = trades.map((t) => TRADE_COLUMNS.map(([, get]) => csvCell(get(t))).join(','));
  downloadBlob([header, ...lines].join('\r\n'), filename, 'text/csv;charset=utf-8;');
}

export function exportTradesExcel(
  trades: readonly Trade[],
  summary: PerformanceSummary,
  filename = 'tradelog-trades.xlsx',
): void {
  const wb = XLSX.utils.book_new();
  const tradeRows = [
    TRADE_COLUMNS.map(([label]) => label),
    ...trades.map((t) => TRADE_COLUMNS.map(([, get]) => get(t) ?? '')),
  ];
  const tradeSheet = XLSX.utils.aoa_to_sheet(tradeRows);
  XLSX.utils.book_append_sheet(wb, tradeSheet, 'Trades');

  const statRows = Object.entries(summary).map(([key, value]) => [key, value]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(statRows), 'Summary');

  const daily = dailyPnl(trades).map((d) => [d.key, d.trades, d.wins, d.losses, d.pnl]);
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([['Date', 'Trades', 'Wins', 'Losses', 'Net P&L'], ...daily]),
    'Daily P&L',
  );
  const monthly = monthlyPnl(trades).map((m) => [m.label, m.trades, m.wins, m.losses, m.pnl]);
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([['Month', 'Trades', 'Wins', 'Losses', 'Net P&L'], ...monthly]),
    'Monthly P&L',
  );
  XLSX.writeFile(wb, filename);
}

export interface PdfReportInput {
  title: string;
  periodLabel: string;
  summary: PerformanceSummary;
  trades: readonly Trade[];
  buckets?: PnlBucket[];
  bucketTitle?: string;
  filename?: string;
}

/** PDF report with statistics, a trade table and a simple P&L bar chart. */
export function exportReportPdf({
  title,
  periodLabel,
  summary,
  trades,
  buckets = [],
  bucketTitle = 'P&L by group',
  filename = 'tradelog-report.pdf',
}: PdfReportInput): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 15, 20);
  doc.rect(0, 0, width, 70, 'F');
  doc.setTextColor(241, 245, 249);
  doc.setFontSize(18);
  doc.text('LE JURNAL TRADING', 40, 32);
  doc.setFontSize(11);
  doc.text(`${title} — ${periodLabel}`, 40, 52);
  doc.setTextColor(30, 41, 59);

  const stats: Array<[string, string]> = [
    ['Initial Balance', formatMoney(summary.initialBalance)],
    ['Current Balance', formatMoney(summary.balance)],
    ['Net P&L', formatMoney(summary.netProfit)],
    ['Gross Profit', formatMoney(summary.grossProfit)],
    ['Gross Loss', formatMoney(summary.grossLoss)],
    ['Total Trades', String(summary.closedTrades)],
    ['Win Rate', formatPercent(summary.winRate)],
    ['Profit Factor', formatProfitFactor(summary.profitFactor)],
    ['Expectancy', formatMoney(summary.expectancy)],
    ['Average R', `${summary.averageRMultiple.toFixed(2)}R`],
    ['Max Drawdown', formatMoney(summary.maxDrawdown)],
    ['Consecutive Losses', String(summary.consecutiveLosses)],
  ];
  autoTable(doc, {
    startY: 90,
    head: [['Metric', 'Value']],
    body: stats,
    theme: 'grid',
    headStyles: { fillColor: [27, 36, 48], textColor: [241, 245, 249] },
    margin: { left: 40 },
    tableWidth: 320,
  });

  let y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;
  if (buckets.length) {
    doc.setFontSize(12);
    doc.text(bucketTitle, 40, y + 30);
    autoTable(doc, {
      startY: y + 40,
      head: [['Group', 'Trades', 'Win Rate', 'Net P&L']],
      body: buckets.map((b) => [b.label, String(b.trades), formatPercent(b.winRate), formatMoney(b.pnl)]),
      theme: 'striped',
      margin: { left: 40 },
      tableWidth: 320,
    });
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    drawBarChart(doc, buckets, 390, 110, width - 430, 170);
  } else {
    drawBarChart(doc, dailyPnl(trades).slice(-14).map((d) => ({ label: d.key.slice(5), pnl: d.pnl })), 390, 110, width - 430, 170);
  }

  doc.addPage();
  autoTable(doc, {
    head: [['Date', 'Instrument', 'Side', 'Entry', 'Exit', 'Lot', 'Net P&L', 'R']],
    body: trades.slice(0, 300).map((t) => [
      t.exitAt?.slice(0, 10) ?? t.entryAt.slice(0, 10),
      t.instrument,
      t.side.toUpperCase(),
      String(t.entryPrice),
      t.exitPrice == null ? '—' : String(t.exitPrice),
      String(t.lotSize),
      formatMoney(t.netPnl ?? 0),
      (t.rMultiple ?? 0).toFixed(2),
    ]),
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [27, 36, 48], textColor: [241, 245, 249] },
  });
  doc.save(filename);
  void y;
}

function drawBarChart(
  doc: jsPDF,
  buckets: readonly { label: string; pnl: number }[],
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (!buckets.length) return;
  doc.setFontSize(11);
  doc.text('P&L distribution', x, y - 12);
  doc.setDrawColor(148, 163, 184);
  doc.line(x, y + h, x + w, y + h);
  const max = Math.max(...buckets.map((b) => Math.abs(b.pnl)), 1);
  const barW = Math.min(38, (w - 20) / buckets.length);
  const zeroY = y + h / 2;
  buckets.slice(0, 12).forEach((b, i) => {
    const bh = (Math.abs(b.pnl) / max) * (h / 2 - 8);
    doc.setFillColor(b.pnl >= 0 ? 34 : 239, b.pnl >= 0 ? 197 : 68, b.pnl >= 0 ? 94 : 68);
    if (b.pnl >= 0) doc.rect(x + 10 + i * (barW + 4), zeroY - bh, barW, bh, 'F');
    else doc.rect(x + 10 + i * (barW + 4), zeroY, barW, bh, 'F');
    doc.setFontSize(7);
    doc.text(b.label.slice(0, 8), x + 10 + i * (barW + 4), y + h + 12);
  });
}

function downloadBlob(content: string, filename: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
