-- Выполнить целиком в Supabase SQL Editor после schema.sql (можно повторно). Данные не удаляет.
begin;
alter table player_state add column if not exists version integer not null default 0;
alter table player_state enable row level security;
alter table world_state enable row level security;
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
commit;
