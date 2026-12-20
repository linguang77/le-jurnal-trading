import type { ISOTimestamp, UUID } from './common';

export interface UserProfile {
  id: UUID;
  email: string;
  fullName?: string | null;
  timezone: string;
  baseCurrency: string;
  createdAt: ISOTimestamp;
}

export interface ImportRowError {
  row: number;
  field: string;
  value: string;
  message: string;
}

export interface ImportPreviewRow {
  row: number;
  valid: boolean;
  errors: ImportRowError[];
  isDuplicate: boolean;
  mapped: Record<string, string | number | null>;
}

export interface ImportJobSummary {
  id: UUID;
  fileName: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  status: 'preview' | 'confirmed' | 'completed' | 'failed';
  createdAt: ISOTimestamp;
}
