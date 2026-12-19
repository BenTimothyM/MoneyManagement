/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */

create extension if not exists "pgcrypto";

-- ===================== TABLES =====================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz default now()
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('cash','bank','ewallet')),
  balance numeric(15,2) not null default 0,
  created_at timestamptz default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  title text not null,
  amount numeric(15,2) not null check (amount > 0),
  type text not null check (type in ('income','expense')),
  category text not null,
  tx_date date not null default current_date,
  created_at timestamptz default now()
);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_wallet_id uuid not null references public.wallets(id) on delete cascade,
  to_wallet_id uuid not null references public.wallets(id) on delete cascade,
  amount numeric(15,2) not null check (amount > 0),
  fee numeric(15,2) not null default 0 check (fee >= 0),
  tx_date date not null default current_date,
  created_at timestamptz default now(),
  check (from_wallet_id <> to_wallet_id)
);

create table public.spending_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period text not null check (period in ('daily','weekly','monthly')),
  amount numeric(15,2) not null default 0 check (amount >= 0),
  unique (user_id, period)
);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('utang','piutang')),
  person_name text not null,
  amount numeric(15,2) not null check (amount > 0),
  description text,
  due_date date,
  status text not null default 'belum_lunas' check (status in ('belum_lunas','lunas')),
  wallet_id uuid references public.wallets(id) on delete set null,
  created_at timestamptz default now()
);

create table public.upcoming_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric(15,2) not null check (amount > 0),
  category text not null,
  due_date date not null,
  created_at timestamptz default now()
);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(15,2) not null check (target_amount > 0),
  saved_amount numeric(15,2) not null default 0 check (saved_amount >= 0),
  created_at timestamptz default now()
);

-- PayLater: akun (platform, limit, jatuh tempo)
create table public.paylater_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  credit_limit numeric(15,2) not null check (credit_limit > 0),
  due_day int not null check (due_day between 1 and 28),
  created_at timestamptz default now()
);

-- PayLater: pembelian (total belanja sebelum dicicil)
create table public.paylater_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.paylater_accounts(id) on delete cascade,
  title text not null,
  amount numeric(15,2) not null check (amount > 0),
  category text not null,
  purchase_date date not null default current_date,
  tenor_months int not null check (tenor_months between 1 and 24),
  created_at timestamptz default now()
);

-- PayLater: cicilan per bulan, dibuat otomatis saat pembelian disimpan
create table public.paylater_installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purchase_id uuid not null references public.paylater_purchases(id) on delete cascade,
  account_id uuid not null references public.paylater_accounts(id) on delete cascade,
  installment_no int not null check (installment_no >= 1),
  amount numeric(15,2) not null check (amount > 0),
  due_date date not null,
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  paid_at timestamptz,
  wallet_id uuid references public.wallets(id) on delete set null,
  unique (purchase_id, installment_no)
);

-- ===================== BALANCE TRIGGERS =====================

create or replace function public.tx_delta(t_type text, t_amount numeric)
returns numeric language sql immutable as $$
  select case when t_type = 'income' then t_amount else -t_amount end
$$;

create or replace function public.apply_transaction_balance()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    update public.wallets set balance = balance - public.tx_delta(old.type, old.amount)
    where id = old.wallet_id;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    update public.wallets set balance = balance + public.tx_delta(new.type, new.amount)
    where id = new.wallet_id;
  end if;
  return coalesce(new, old);
end $$;

create trigger trg_transactions_balance
after insert or update or delete on public.transactions
for each row execute function public.apply_transaction_balance();

create or replace function public.apply_transfer_balance()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    update public.wallets set balance = balance + old.amount + old.fee where id = old.from_wallet_id;
    update public.wallets set balance = balance - old.amount where id = old.to_wallet_id;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    update public.wallets set balance = balance - new.amount - new.fee where id = new.from_wallet_id;
    update public.wallets set balance = balance + new.amount where id = new.to_wallet_id;
  end if;
  return coalesce(new, old);
end $$;

create trigger trg_transfers_balance
after insert or update or delete on public.transfers
for each row execute function public.apply_transfer_balance();

-- ===================== NEW USER ONBOARDING =====================

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));

  insert into public.wallets (user_id, name, type) values
    (new.id, 'Kas Tunai', 'cash'),
    (new.id, 'Rekening Bank', 'bank'),
    (new.id, 'E-Wallet', 'ewallet');

  insert into public.spending_limits (user_id, period, amount) values
    (new.id, 'daily', 0),
    (new.id, 'weekly', 0),
    (new.id, 'monthly', 0);

  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ===================== ROW LEVEL SECURITY =====================

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.transfers enable row level security;
alter table public.spending_limits enable row level security;
alter table public.debts enable row level security;
alter table public.upcoming_expenses enable row level security;
alter table public.savings_goals enable row level security;
alter table public.paylater_accounts enable row level security;
alter table public.paylater_purchases enable row level security;
alter table public.paylater_installments enable row level security;

create policy "owner_profiles" on public.profiles for all
  using (auth.uid() = id) with check (auth.uid() = id);
create policy "owner_wallets" on public.wallets for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_transactions" on public.transactions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_transfers" on public.transfers for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_spending_limits" on public.spending_limits for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_debts" on public.debts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_upcoming_expenses" on public.upcoming_expenses for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_savings_goals" on public.savings_goals for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_paylater_accounts" on public.paylater_accounts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_paylater_purchases" on public.paylater_purchases for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_paylater_installments" on public.paylater_installments for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
