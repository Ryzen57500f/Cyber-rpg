-- Cyber RPG Database Schema for Supabase (Этап 6)
-- Выполнить в Supabase SQL Editor после создания проекта

-- Игроки (id привязан к auth.users.id)
create table players (
  id uuid references auth.users(id) primary key,
  username text unique not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Состояние игрока (весь STATE как JSONB)
create table player_state (
  player_id uuid references auth.users(id) primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Кланы
create table clans (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  tag text not null,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Участники кланов
create table clan_members (
  id uuid default gen_random_uuid() primary key,
  clan_id uuid references clans(id) on delete cascade not null,
  player_id uuid references auth.users(id) on delete cascade not null,
  role text default 'member',
  joined_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique(clan_id, player_id)
);

-- Территории
create table territories (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  region_id text not null,
  owner_clan_id uuid references clans(id) on delete set null,
  controlled_at timestamp with time zone
);

-- Рынок: объявления
create table market_listings (
  id uuid default gen_random_uuid() primary key,
  seller_id uuid references auth.users(id) on delete cascade not null,
  item_name text not null,
  item_type text not null,
  price integer not null,
  quantity integer default 1,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Рынок: история сделок
create table market_transactions (
  id uuid default gen_random_uuid() primary key,
  listing_id uuid references market_listings(id) on delete cascade not null,
  buyer_id uuid references auth.users(id) on delete cascade not null,
  seller_id uuid references auth.users(id) on delete cascade not null,
  price integer not null,
  quantity integer default 1,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Состояние мира (общее для всех игроков): уничтоженные серверы-боссы
create table world_state (
  id uuid default gen_random_uuid() primary key,
  key text unique not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Включаем RLS
alter table players enable row level security;
alter table player_state enable row level security;
alter table clans enable row level security;
alter table clan_members enable row level security;
alter table territories enable row level security;
alter table market_listings enable row level security;
alter table market_transactions enable row level security;

-- Политики: каждый игрок видит и правит только свои данные
create policy "Игрок видит свой профиль" on players for select using (auth.uid() = id);
create policy "Игрок правит свой профиль" on players for update using (auth.uid() = id);

create policy "Игрок видит своё состояние" on player_state for select using (auth.uid() = player_id);
create policy "Игрок создаёт своё состояние" on player_state for insert with check (auth.uid() = player_id);
create policy "Игрок правит своё состояние" on player_state for update using (auth.uid() = player_id);

create policy "Кланы видны всем" on clans for select using (true);
create policy "Участники кланов видны всем" on clan_members for select using (true);
create policy "Территории видны всем" on territories for select using (true);
create policy "Объявления рынка видны всем" on market_listings for select using (true);
create policy "История сделок видна всем" on market_transactions for select using (true);

-- Мировое состояние видно и правится всеми (общий мир для всех игроков, MVP)
create policy "Мировое состояние видно всем" on world_state for select using (true);
create policy "Мировое состояние создаётся всеми" on world_state for insert with check (true);
create policy "Мировое состояние правится всеми" on world_state for update using (true);
