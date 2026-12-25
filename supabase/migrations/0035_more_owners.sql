-- A home may have up to six owners, such as a family. One of them is still the main owner, who looks after the bank and who has access.
create or replace function public.add_owner(p_home uuid, p_email text, p_team boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from homes where id = p_home for update;
  if (select count(*) from owners where home = p_home) >= 6 then raise exception 'A home can have up to 6 owners. Remove one first.'; end if;
  insert into owners (home, email) values (p_home, lower(trim(p_email)));
end $$;
