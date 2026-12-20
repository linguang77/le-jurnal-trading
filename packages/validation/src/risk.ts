import { z } from 'zod';
import { DEFAULT_TRADING_RULES } from '@tradelog/shared-types';

export const tradingRulesSchema = z.object({
  maxRiskPerTradePercent: z.coerce.number().min(0.1).max(20),
  maxDailyLossPercent: z.coerce.number().min(0.1).max(50),
  maxDailyProfitTargetPercent: z.coerce.number().min(0.1).max(100),
  maxTotalOpenRiskPercent: z.coerce.number().min(0.1).max(100),
  maxDrawdownPercent: z.coerce.number().min(0.1).max(100),
  maxConsecutiveLosses: z.coerce.number().int().min(1).max(20),
  requireStopLoss: z.boolean(),
});

export type TradingRulesFormValues = z.input<typeof tradingRulesSchema>;
export { DEFAULT_TRADING_RULES };
