-- Freely selectable trading rules (checklist + custom rules).
-- RLS is already enabled on public.trading_rules in 0003_rls_policies.sql.

alter table if exists public.trading_rules
  add column if not exists selected_rules jsonb not null default '{"selectedRuleIds":[],"customRules":[]}'::jsonb;
