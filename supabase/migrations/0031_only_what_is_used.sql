-- Supabase gives everyone every right on a new table. The access rules decide who reads and changes rows, but they do not cover
-- emptying a whole table, so nobody but our server keeps that right, or the others the site never uses.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
do $$ begin if current_setting('server_version_num')::int >= 170000 then execute 'revoke maintain on all tables in schema public from anon, authenticated'; end if; end $$;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
