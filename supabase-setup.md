# Supabase Setup — Abusum Chai & Coffee (Step by Step)

Ismail ke liye — asaan Roman Urdu me. Sab free hai.

## Step 1 — Supabase account banao
1. Browser me kholo: **supabase.com**
2. **Start your project** dabao → GitHub se login karo (jo account pehle banaya tha)
3. **New Project** dabao
4. Naam likho: **abusum-chai-coffee**
5. Database Password: koi mazboot password likho aur **kahin likh kar rakh lo** (yeh Supabase ka password hai, kahin share nahi karna)
6. Region: **Singapore** chuno (Pakistan ke sab se qareeb)
7. **Create new project** dabao — 2 minute lagega

## Step 2 — Tables banao (SQL chalao)
1. Left side **SQL Editor** par click karo
2. **New query** dabao
3. Neeche wala poora SQL copy kar ke paste karo, phir **Run** dabao

```sql
-- Menu items (chai/coffee)
create table menu_items (
  id bigint generated always as identity primary key,
  name text not null,
  description text,
  price int not null,
  category text not null,
  image_url text,
  prep_minutes int default 15,
  available boolean default true
);

-- Tables (restaurant ki tables)
create table tables (
  id bigint generated always as identity primary key,
  number int unique not null
);

-- Orders (har order)
create table orders (
  id bigint generated always as identity primary key,
  table_number int not null,
  status text not null default 'New',
  total int not null,
  payment_method text,
  instructions text,
  created_at timestamptz default now()
);

-- Order items (order me kya kya hai)
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint references orders(id) on delete cascade,
  menu_item_id bigint references menu_items(id),
  name text not null,
  qty int not null,
  price int not null
);

-- Sample menu (wahi 8 items jo homepage par hain)
insert into menu_items (name, description, price, category, image_url, prep_minutes, available) values
('Masala Chai', 'Masala rice, chicken, raita, salad', 350, 'Desi', 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?q=80&w=800&auto=format&fit=crop', 15, true),
('Cutting Chai', 'Desi ghee, green chilli, ginger', 850, 'Desi', 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?q=80&w=800&auto=format&fit=crop', 20, true),
('Doodh Patti', 'Crispy chicken, cheese, fries', 450, 'Fast Food', 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=800&auto=format&fit=crop', 10, true),
('Adrak Chai', 'Cheese, chicken tikka, capsicum', 950, 'Fast Food', 'https://images.unsplash.com/photo-1513104890138-7c749659a591?q=80&w=800&auto=format&fit=crop', 20, true),
('Elaichi Chai', 'Seekh kabab, malai boti, naan', 1200, 'BBQ', 'https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=800&auto=format&fit=crop', 25, false),
('Kashmiri Chai', 'Crispy fries, chat masala', 200, 'Fast Food', 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?q=80&w=800&auto=format&fit=crop', 8, true),
('Kulhad Chai', '2 pcs, warm, with rabri', 150, 'Dessert', 'https://images.unsplash.com/photo-1551024506-0bccd828d307?q=80&w=800&auto=format&fit=crop', 5, true),
('Green Tea', 'Chilled, 345ml bottle', 120, 'Dessert', 'https://images.unsplash.com/photo-1554866585-cd94860890b7?q=80&w=800&auto=format&fit=crop', 2, true);

-- Tables 1 se 8
insert into tables (number) values (1),(2),(3),(4),(5),(6),(7),(8);
```

Agar **"Success. No rows returned"** aaye to tables ban gayi hain. ✅

## Step 3 — Keys nikalo (URL + anon key)
1. Left side neeche **Settings** (gear icon) → **API**
2. Wahan 2 cheezein dikhengi:
   - **Project URL** (jaise https://xyzcompany.supabase.co)
   - **anon public key** (lambi si key)
3. Dono ko copy kar ke kahin likh lo — ye code me lagengi

## Step 4 — VS Code me .env.local file banao
1. VS Code me **restaurant-qr** folder par right-click → **New File** → naam: **.env.local**
2. Is me ye 2 lines paste karo (apni asli values se):

```
NEXT_PUBLIC_SUPABASE_URL=https://APNI-PROJECT-URL.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=APNI-ANON-KEY-YAHAN
```

3. Save karo (**Ctrl + S**)
4. **Zaroori:** dev server band karo (terminal me **Ctrl + C**) aur dobara chalao (`npm run dev`) — warna nayi keys nahi parhegi

## Step 5 — Supabase client file banao
1. **app** folder par right-click → **New Folder** → naam: **lib**
2. **lib** folder par right-click → **New File** → naam: **supabase.ts**
3. Neeche wala code paste karo → **Ctrl + S**

```ts
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(url, key);
```

## Step 6 — Check karo (Table Editor me dekho)
1. Supabase me left side **Table Editor** par click karo
2. **menu_items** kholo — 8 items dikhne chahiye
3. **tables** kholo — 1 se 8 dikhne chahiye

Bas — Supabase ready hai. Agla kaam: menu, cart aur kitchen ko Supabase se jorna (sample data ki jagah asli data aayega, aur order karne par order asli me save hoga).

---
Banaya: 25 Nov 2026 — CRAFTLOGIC
