-- ----------------------------------------------------------------------------
-- Creating a share link locks its trip first (trip_lock also checks the
-- workspace), so two links created at the same moment can't both pass the
-- 20-links-per-trip count. Same signature as 20261124120000.
-- ----------------------------------------------------------------------------

create or replace function public.share_link_create(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_link_id uuid,
  p_name text,
  p_access_level public.share_access_level,
  p_password_hash text,
  p_actor uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.trip_lock(p_workspace_id, p_trip_id);

  if p_password_hash is null then
    raise exception 'A share link needs a password' using errcode = 'TR422', detail = 'password';
  end if;

  if (select count(*) from public.trip_share_links l where l.trip_id = p_trip_id) >= 20 then
    raise exception 'Too many share links' using errcode = 'TR422', detail = 'too_many_links';
  end if;

  insert into public.trip_share_links (id, trip_id, name, access_level, enabled, password_hash, created_by)
  values (p_link_id, p_trip_id, btrim(p_name), p_access_level, true, p_password_hash, p_actor);
end;
$$;

revoke execute on function public.share_link_create(uuid, uuid, uuid, text, public.share_access_level, text, uuid)
  from public, anon, authenticated;
grant execute on function public.share_link_create(uuid, uuid, uuid, text, public.share_access_level, text, uuid)
  to service_role;
