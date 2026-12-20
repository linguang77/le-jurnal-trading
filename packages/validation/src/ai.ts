import { z } from 'zod';

export const aiAnalysisRequestSchema = z.object({
  period: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  accountId: z.string().uuid().optional(),
  /** Server fetches the real records for these IDs; client never sends trade content. */
  tradeIds: z.array(z.string().uuid()).max(5000).optional(),
});

export const aiReportSchema = z.object({
  period: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  summary: z.string().min(10),
  performance: z.record(z.union([z.number(), z.string()])),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  mistakes: z.array(
    z.object({
      type: z.string(),
      evidence: z.string(),
      recommendation: z.string(),
    }),
  ),
  recommendations: z.array(z.string()),
  sample_size: z.number().int().min(0),
  confidence_notes: z.array(z.string()),
});

export type AiAnalysisRequest = z.infer<typeof aiAnalysisRequestSchema>;
