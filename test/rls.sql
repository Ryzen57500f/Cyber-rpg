-- Проверка прав на чистом локальном PostgreSQL (имитация ролей Supabase)
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
\i schema.sql
\i migration_6_4.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into player_state(player_id, state) values ('00000000-0000-0000-0000-000000000001','{"gold":50}'), ('00000000-0000-0000-0000-000000000002','{"gold":9}');
set role authenticated; set test.uid = '00000000-0000-0000-0000-000000000001';
select 'видит строк: ' || count(*) from player_state;
update player_state set state='{"gold":999999}';
insert into player_state(player_id) values (auth.uid());
delete from player_state;
update world_state set value='{}';
insert into world_state(key) values ('servers');
select destroy_server(0);
reset role;
set role service_role;
select destroy_server(1); select destroy_server(2);
select 'мир: ' || (value->>'servers') from world_state;
reset role;
select 'золото после атак: ' || string_agg(state->>'gold', ',' order by player_id) from player_state;
