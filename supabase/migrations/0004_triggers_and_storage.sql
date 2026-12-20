-- TRADELOG PRO — timestamps, default user setup and screenshot storage.

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_accounts_updated on public.trading_accounts;
create trigger trg_accounts_updated before update on public.trading_accounts
  for each row execute function public.set_updated_at();
drop trigger if exists trg_rules_updated on public.trading_rules;
create trigger trg_rules_updated before update on public.trading_rules
  for each row execute function public.set_updated_at();
drop trigger if exists trg_trades_updated on public.trades;
create trigger trg_trades_updated before update on public.trades
  for each row execute function public.set_updated_at();
drop trigger if exists trg_imports_updated on public.import_jobs;
create trigger trg_imports_updated before update on public.import_jobs
  for each row execute function public.set_updated_at();
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile, a default account and default rules for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;

  insert into public.trading_accounts (user_id, name, broker, currency, initial_balance, balance)
  values (new.id, 'Main Trading Account', 'My Broker', 'USD', 10000, 10000)
  on conflict do nothing;

  insert into public.trading_rules (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Screenshot storage bucket. Objects are stored as <user_id>/<trade_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trade-screenshots', 'trade-screenshots', false, 10485760,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists "screenshots read own" on storage.objects;
create policy "screenshots read own" on storage.objects for select
  using (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "screenshots insert own" on storage.objects;
create policy "screenshots insert own" on storage.objects for insert
  with check (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "screenshots delete own" on storage.objects;
create policy "screenshots delete own" on storage.objects for delete
  using (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
