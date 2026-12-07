-- ============================================
-- Abusum — Chat + Staff Roles (Supabase)
-- Supabase dashboard → SQL Editor → New query →
-- ye poora SQL paste karo → Run dabao
-- (Pehle wala supabase-setup.md wala SQL pehle se chala ho
--  to bhi chalega — ye NAYI tables banata hai,
--  purani tables ko nahi chheerta.)
-- ============================================

-- ---- Chat messages — customer aur staff ki baat-cheet ----
create table if not exists chat_messages (
  id bigint generated always as identity primary key,
  table_number int not null,
  sender text not null check (sender in ('customer', 'staff')),
  sender_name text not null default 'Customer',
  message text not null,
  kind text not null default 'text' check (kind in ('text', 'bill')),
  bill_total int,
  created_at timestamptz default now()
);

-- ---- Staff — naam + 4-digit PIN + role ----
-- Naam unique hai taa ke SQL dobara chalane par
-- demo staff do dafa na ban jaye.
create table if not exists staff (
  id bigint generated always as identity primary key,
  name text unique not null,
  pin text not null,
  role text not null check (role in ('owner', 'manager', 'waiter', 'kitchen', 'cashier')),
  created_at timestamptz default now()
);

-- ---- Demo staff (PIN badal lo — ye sirf test ke liye hain) ----
-- Owner: 1111 · Manager: 2222 · Waiter: 3333
-- Kitchen: 4444 · Cashier: 5555
insert into staff (name, pin, role) values
  ('Owner', '1111', 'owner'),
  ('Manager', '2222', 'manager'),
  ('Waiter', '3333', 'waiter'),
  ('Kitchen', '4444', 'kitchen'),
  ('Cashier', '5555', 'cashier')
on conflict (name) do nothing;

-- ---- RLS — demo ke liye khula hai (anon sab parh/bhej sakta hai) ----
-- NOTE: ye demo-open hai. Asli restaurant me baad me policies
-- tight karenge (sirf login wala staff + apni table ka customer).
-- Abhi ke liye khula rakho.
alter table chat_messages enable row level security;
alter table staff enable row level security;

drop policy if exists "chat demo open" on chat_messages;
create policy "chat demo open" on chat_messages
  for all using (true) with check (true);

drop policy if exists "staff demo open" on staff;
create policy "staff demo open" on staff
  for all using (true) with check (true);

-- ---- Realtime ON — naya message aate hi sab ke screen par foran aaye ----
alter publication supabase_realtime add table chat_messages;
