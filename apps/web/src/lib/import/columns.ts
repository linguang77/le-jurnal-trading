import type { ColumnKey } from '@tradelog/validation';

export const COLUMNS: Array<{ key: ColumnKey; label: string; required: boolean }> = [
  { key: 'instrument', label: 'Instrument', required: true },
  { key: 'marketCategory', label: 'Market Category', required: false },
  { key: 'side', label: 'Buy/Sell', required: true },
  { key: 'entryDate', label: 'Entry Date', required: true },
  { key: 'entryTime', label: 'Entry Time', required: false },
  { key: 'exitDate', label: 'Exit Date', required: false },
  { key: 'exitTime', label: 'Exit Time', required: false },
  { key: 'entryPrice', label: 'Entry Price', required: true },
  { key: 'exitPrice', label: 'Exit Price', required: false },
  { key: 'stopLoss', label: 'Stop Loss', required: false },
  { key: 'takeProfit', label: 'Take Profit', required: false },
  { key: 'lotSize', label: 'Lot Size / Volume', required: true },
  { key: 'commission', label: 'Commission', required: false },
  { key: 'swap', label: 'Swap', required: false },
  { key: 'fundingFee', label: 'Funding Fee', required: false },
  { key: 'strategy', label: 'Strategy', required: false },
  { key: 'setup', label: 'Setup', required: false },
  { key: 'marketCondition', label: 'Market Condition', required: false },
  { key: 'emotionalCondition', label: 'Emotional Condition', required: false },
  { key: 'mistakes', label: 'Mistakes', required: false },
  { key: 'notes', label: 'Notes', required: false },
  { key: 'status', label: 'Status', required: false },
];

export type { ColumnKey };
