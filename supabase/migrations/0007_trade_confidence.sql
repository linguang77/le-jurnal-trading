-- LE JURNAL TRADING — confidence level with emoji scale
ALTER TABLE public.trades
  ADD COLUMN IF NOT EXISTS confidence TEXT CHECK (
    confidence IS NULL OR confidence IN (
      'sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi'
    )
  );

COMMENT ON COLUMN public.trades.confidence IS 'Trader confidence at entry, chosen from an emoji scale.';
