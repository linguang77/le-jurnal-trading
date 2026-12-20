-- LE JURNAL TRADING — TradingView manual journal fields on trades
-- Adds structured chart URL, four screenshot categories, origin source and
-- alert linkage. All columns are nullable so existing records remain valid.

ALTER TABLE public.trades
  ADD COLUMN IF NOT EXISTS chart_url TEXT,
  ADD COLUMN IF NOT EXISTS entry_confirmation_screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS during_trade_screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS source TEXT CHECK (
    source IS NULL OR source IN ('manual', 'mt4', 'mt5', 'tradingview', 'excel')
  ),
  ADD COLUMN IF NOT EXISTS linked_alert_id UUID;

COMMENT ON COLUMN public.trades.chart_url IS 'TradingView chart URL used for the manual journal.';
COMMENT ON COLUMN public.trades.source IS 'Record origin. TradingView alerts are never stored as trades; only manual journal entries use source=tradingview.';
COMMENT ON COLUMN public.trades.linked_alert_id IS 'TradingView alert matched or manually linked to this executed trade.';

CREATE INDEX IF NOT EXISTS idx_trades_source ON public.trades (user_id, source);
CREATE INDEX IF NOT EXISTS idx_trades_linked_alert ON public.trades (user_id, linked_alert_id);
