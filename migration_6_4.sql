-- Выполнить целиком в Supabase SQL Editor после schema.sql (можно повторно). Данные не удаляет.
begin;

-- В старой базе таблицы world_state нет. Создаём только её;
-- существующие таблицы и строки игроков не пересоздаются и не очищаются.
create table if not exists public.world_state (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

-- Версия нужна для защиты сохранений от перезаписи устаревшим состоянием.
alter table public.player_state
  add column if not exists version integer not null default 0;
alter table public.player_state enable row level security;
alter table public.world_state enable row level security;
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname='public' and tablename in ('player_state','world_state')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;
create policy "Игрок видит своё состояние" on player_state for select to authenticated using (auth.uid() = player_id);
create policy "Мировое состояние видно всем" on world_state for select using (true);
revoke insert, update, delete, truncate on player_state, world_state from anon, authenticated;
grant select, insert, update on player_state, world_state to service_role;
-- Атомарно: одновременные победы разных игроков не затирают друг друга
create or replace function destroy_server(idx int) returns void language plpgsql set search_path = public as $$
begin
  if idx < 0 or idx > 4 then raise exception 'bad index'; end if;
  insert into world_state(key, value) values ('servers', '{"servers":[false,false,false,false,false]}') on conflict (key) do nothing;
  update world_state set value = jsonb_set(case when value ? 'servers' then value else '{"servers":[false,false,false,false,false]}'::jsonb end, array['servers', idx::text], 'true'), updated_at = now() where key = 'servers';
end $$;
revoke all on function destroy_server(int) from public, anon, authenticated;
grant execute on function destroy_server(int) to service_role;
-- Атомарная победа над глобальным боссом: захват сервера и награда игроку
-- сохраняются в одной транзакции. При проигрыше CAS обновления игрока
-- функция не меняет ни состояние мира, ни состояние персонажа.
create or replace function finish_boss_battle(
  p_player_id uuid,
  p_expected_version integer,
  p_state jsonb,
  p_server_idx integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $function$
declare
  current_servers jsonb;
  changed integer;
begin
  if p_server_idx < 0 or p_server_idx > 4 then
    raise exception 'bad server index';
  end if;

  insert into world_state(key, value)
  values ('servers', '{"servers":[false,false,false,false,false]}')
  on conflict (key) do nothing;

  select coalesce(value->'servers', '[false,false,false,false,false]'::jsonb)
    into current_servers
    from world_state where key = 'servers' for update;

  if coalesce((current_servers->>p_server_idx)::boolean, false) then
    return false;
  end if;

  update player_state
     set state = p_state,
         version = version + 1,
         updated_at = now()
   where player_id = p_player_id
     and version = p_expected_version;
  get diagnostics changed = row_count;

  if changed <> 1 then
    return false;
  end if;

  update world_state
     set value = jsonb_set(
       case when value ? 'servers' then value
            else '{"servers":[false,false,false,false,false]}'::jsonb end,
       array['servers', p_server_idx::text], 'true'::jsonb
     ),
     updated_at = now()
   where key = 'servers';

  return true;
end;
$function$;

revoke all on function finish_boss_battle(uuid, integer, jsonb, integer) from public, anon, authenticated;
grant execute on function finish_boss_battle(uuid, integer, jsonb, integer) to service_role;
commit;
