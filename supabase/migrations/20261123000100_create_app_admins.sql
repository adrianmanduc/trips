-- ============================================================================
-- App admins
-- ============================================================================

-- Allowlisted Auth users with equal access to every trip. Rows are added and
-- removed out of band (SQL editor or psql) after the user has signed in with
-- Google once; the app never writes this table. Any other authenticated
-- identity has no app access.
create table public.app_admins (
  user_id uuid primary key
    references auth.users(id)
    on delete cascade,

  created_at timestamptz not null default now()
);

comment on table public.app_admins is
  'Auth users allowed to use the app. Managed out of band; the app only reads it.';


alter table public.app_admins enable row level security;

-- No direct access for browser roles; membership is checked through
-- is_app_admin() below.
revoke all
on table public.app_admins
from anon, authenticated;


-- True when the calling session's user is an app admin. Security definer so
-- it can read app_admins without exposing the table; it only ever answers for
-- auth.uid(), never for an arbitrary user id.
create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_admins
    where user_id = (select auth.uid())
  );
$$;

revoke execute
on function public.is_app_admin()
from public, anon;

grant execute
on function public.is_app_admin()
to authenticated, service_role;
