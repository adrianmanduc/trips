-- ============================================================================
-- Workspaces: the tenant boundary
-- ============================================================================
--
-- Every trip belongs to exactly one workspace, and people get access through
-- workspace membership. v1 has one workspace whose owners are the two admins;
-- there is no sign-up or invite flow, so memberships are managed with SQL
-- (see README, "Admin access"). Replaces the global app_admins allowlist.

create type public.workspace_role as enum ('owner', 'admin');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is
  'Tenant boundary: every trip belongs to one workspace.';

create table public.workspace_members (
  workspace_id uuid not null
    references public.workspaces(id)
    on delete cascade,
  user_id uuid not null
    references auth.users(id)
    on delete cascade,
  role public.workspace_role not null default 'admin',
  created_at timestamptz not null default now(),

  primary key (workspace_id, user_id)
);

comment on table public.workspace_members is
  'Who may use a workspace, and with which role. Managed out of band in v1.';

create index workspace_members_user_idx on public.workspace_members (user_id, created_at);


-- Existing admins become owners of one workspace.
do $$
declare
  v_workspace_id uuid;
begin
  if exists (select 1 from public.app_admins) then
    insert into public.workspaces (name) values ('Trips') returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    select v_workspace_id, user_id, 'owner'
    from public.app_admins;
  end if;
end;
$$;

drop function public.is_app_admin();
drop table public.app_admins;


-- The signed-in user's workspaces, for the server to resolve who is asking.
-- Answers only for auth.uid(), never for an arbitrary user.
create or replace function public.my_workspaces()
returns table (workspace_id uuid, role public.workspace_role, workspace_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.workspace_id, m.role, w.name
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = (select auth.uid())
  order by m.created_at, m.workspace_id;
$$;

revoke execute on function public.my_workspaces() from public, anon;
grant execute on function public.my_workspaces() to authenticated, service_role;


-- Provisioning helper for operators: creates a workspace owned by one user.
create or replace function public.create_workspace(p_name text, p_owner uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_workspace_id uuid;
begin
  insert into public.workspaces (name) values (p_name) returning id into v_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_workspace_id, p_owner, 'owner');

  return v_workspace_id;
end;
$$;

revoke execute on function public.create_workspace(text, uuid) from public, anon, authenticated;
grant execute on function public.create_workspace(text, uuid) to service_role;


alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

revoke all on table public.workspaces from public, anon, authenticated;
revoke all on table public.workspace_members from public, anon, authenticated;
grant all on table public.workspaces to service_role;
grant all on table public.workspace_members to service_role;
