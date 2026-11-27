-- ----------------------------------------------------------------------------
-- Usage counters: the application's own hard caps on what costs money.
--
-- Google bills the project for map loads and place lookups. Google's own
-- quotas are a setting someone has to make; these counters are enforced here
-- whatever that setting is. Before the server hands out the map key or calls
-- the Places API it claims the use with `usage_claim`, which counts it against
-- one or more limits at once (for example this workspace today and the whole
-- project this month) and refuses, counting nothing, when any of them is
-- reached. The limits themselves live in the application
-- (`src/features/trips/server/usage.ts`).
--
-- A counter is not part of a trip: it names no trip content, only a kind of
-- use, who it is counted for and the period.
-- ----------------------------------------------------------------------------

create table public.usage_counters (
  -- What was used, e.g. 'map_load', 'place_locate'.
  kind text not null check (char_length(kind) between 1 and 40),
  -- Who it is counted for, e.g. 'project', 'workspace:<id>', 'link:<id>'.
  scope text not null check (char_length(scope) between 1 and 80),
  -- The first day (UTC) of the day or month counted.
  period_start date not null,
  used integer not null default 0 check (used >= 0),
  primary key (kind, scope, period_start)
);

alter table public.usage_counters enable row level security;
revoke all on table public.usage_counters from public, anon, authenticated;
grant all on table public.usage_counters to service_role;

-- Claims `p_count` uses of `p_kind` against every limit given: limit i is
-- `p_limits[i]` uses per `p_periods[i]` ('day' or 'month', UTC) for
-- `p_scopes[i]`. All of them are counted, or none: returns false, counting
-- nothing, when any limit would be passed. Counter rows are locked in the
-- order given, so callers name their scopes in one fixed order.
create or replace function public.usage_claim(
  p_kind text,
  p_count integer,
  p_scopes text[],
  p_periods text[],
  p_limits integer[]
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_size integer := coalesce(array_length(p_scopes, 1), 0);
  v_starts date[] := '{}';
  v_start date;
  v_used integer;
  v_index integer;
begin
  if p_count is null or p_count < 1 then
    raise exception 'usage_claim: count must be at least 1' using errcode = '22023';
  end if;

  if v_size = 0
    or coalesce(array_length(p_periods, 1), 0) <> v_size
    or coalesce(array_length(p_limits, 1), 0) <> v_size then
    raise exception 'usage_claim: scopes, periods and limits must be given together' using errcode = '22023';
  end if;

  for v_index in 1..v_size loop
    if p_periods[v_index] = 'day' then
      v_start := v_today;
    elsif p_periods[v_index] = 'month' then
      v_start := date_trunc('month', v_today)::date;
    else
      raise exception 'usage_claim: unknown period' using errcode = '22023';
    end if;

    if p_limits[v_index] is null or p_scopes[v_index] is null then
      raise exception 'usage_claim: a scope and its limit are required' using errcode = '22023';
    end if;

    v_starts := v_starts || v_start;

    insert into public.usage_counters (kind, scope, period_start)
    values (p_kind, p_scopes[v_index], v_start)
    on conflict do nothing;

    select c.used into v_used
    from public.usage_counters c
    where c.kind = p_kind and c.scope = p_scopes[v_index] and c.period_start = v_start
    for update;

    if v_used + p_count > p_limits[v_index] then
      return false;
    end if;
  end loop;

  for v_index in 1..v_size loop
    update public.usage_counters c
    set used = c.used + p_count
    where c.kind = p_kind and c.scope = p_scopes[v_index] and c.period_start = v_starts[v_index];
  end loop;

  return true;
end;
$$;

-- Maintenance: forgets counters of periods that ended before `p_before`.
create or replace function public.usage_forget(p_before date)
returns integer
language sql
set search_path = ''
as $$
  with gone as (
    delete from public.usage_counters c where c.period_start < p_before returning 1
  )
  select count(*)::integer from gone;
$$;

revoke execute on function public.usage_claim(text, integer, text[], text[], integer[]) from public, anon, authenticated;
grant execute on function public.usage_claim(text, integer, text[], text[], integer[]) to service_role;
revoke execute on function public.usage_forget(date) from public, anon, authenticated;
grant execute on function public.usage_forget(date) to service_role;

-- Every night: keep the current and the previous month, for looking back.
select cron.schedule(
  'forget-old-usage',
  '23 3 * * *',
  $$ select public.usage_forget((date_trunc('month', now() at time zone 'utc') - interval '1 month')::date) $$
);
