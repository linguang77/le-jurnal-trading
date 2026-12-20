-- TRADELOG PRO — seed reference instrument templates.
-- These rows are user_id = NULL global templates. They are NOT broker facts;
-- traders must verify and override them per broker. Demo trade records are
-- generated locally in the clearly-labelled demo environment (no fake records
-- are inserted into real accounts).

insert into public.instruments
  (user_id, broker, symbol, name, category, contract_size, base_currency, quote_currency,
   pip_size, tick_size, tick_value, has_swap)
values
  (null, null, 'EURUSD', 'Euro / US Dollar', 'forex', 100000, 'EUR', 'USD', 0.0001, 0.00001, 1, true),
  (null, null, 'GBPUSD', 'British Pound / US Dollar', 'forex', 100000, 'GBP', 'USD', 0.0001, 0.00001, 1, true),
  (null, null, 'USDJPY', 'US Dollar / Japanese Yen', 'forex', 100000, 'USD', 'JPY', 0.01, 0.001, 1000, true),
  (null, null, 'AUDUSD', 'Australian Dollar / US Dollar', 'forex', 100000, 'AUD', 'USD', 0.0001, 0.00001, 1, true),
  (null, null, 'USDCAD', 'US Dollar / Canadian Dollar', 'forex', 100000, 'USD', 'CAD', 0.0001, 0.00001, 1, true),
  (null, null, 'XAUUSD', 'Gold / US Dollar', 'xauusd', 100, 'XAU', 'USD', 0.01, 0.01, 1, true),
  (null, null, 'XAGUSD', 'Silver / US Dollar', 'xauusd', 5000, 'XAG', 'USD', 0.01, 0.01, 50, true),
  (null, null, 'BTCUSDT', 'Bitcoin / Tether', 'crypto', 1, 'BTC', 'USDT', 0.01, 0.01, 0.01, false),
  (null, null, 'ETHUSDT', 'Ethereum / Tether', 'crypto', 1, 'ETH', 'USDT', 0.01, 0.01, 0.01, false),
  (null, null, 'SOLUSDT', 'Solana / Tether', 'crypto', 1, 'SOL', 'USDT', 0.01, 0.01, 0.01, false)
on conflict do nothing;
