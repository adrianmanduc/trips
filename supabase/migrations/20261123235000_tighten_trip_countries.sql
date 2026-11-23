-- The first countries check let through empty strings, nulls and repeats
-- (array_to_string skips nulls; the pattern allowed an empty list string).
-- Match the application: at most 30 distinct two-letter upper-case codes.
-- Which codes exist is checked by the application (ISO 3166-1 list).

create or replace function public.is_country_list(p_codes text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_codes) <= 30
    and array_position(p_codes, null) is null
    and (cardinality(p_codes) = 0 or array_to_string(p_codes, ',') ~ '^[A-Z]{2}(,[A-Z]{2})*$')
    and cardinality(p_codes) = (select count(distinct code) from unnest(p_codes) as code);
$$;

revoke execute on function public.is_country_list(text[]) from public, anon, authenticated;
grant execute on function public.is_country_list(text[]) to service_role;

alter table public.trips drop constraint trips_countries_check;

alter table public.trips
  add constraint trips_countries_check check (public.is_country_list(countries));
