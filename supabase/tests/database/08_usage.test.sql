-- Usage counters: a claim is counted against every limit given or against
-- none, a reached limit refuses, days and months are counted apart, and
-- browser roles reach neither the counters nor the functions.
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

select is(
  public.usage_claim('test_kind', 1, array['test:a', 'test:all'], array['day', 'month'], array[2, 3]),
  true, 'a claim inside every limit is allowed'
);
select is(
  public.usage_claim('test_kind', 1, array['test:a', 'test:all'], array['day', 'month'], array[2, 3]),
  true, 'and again, up to the limit'
);
select is(
  public.usage_claim('test_kind', 1, array['test:a', 'test:all'], array['day', 'month'], array[2, 3]),
  false, 'a claim past the first limit is refused'
);
select results_eq(
  $$ select scope, used from public.usage_counters where kind = 'test_kind' order by scope $$,
  $$ values ('test:a'::text, 2), ('test:all'::text, 2) $$,
  'a refused claim counts nothing'
);

select is(
  public.usage_claim('test_kind', 1, array['test:b', 'test:all'], array['day', 'month'], array[2, 3]),
  true, 'another scope has its own count'
);
select is(
  public.usage_claim('test_kind', 1, array['test:b', 'test:all'], array['day', 'month'], array[2, 3]),
  false, 'the shared limit refuses although the scope''s own has room'
);
select is(
  (select used from public.usage_counters where kind = 'test_kind' and scope = 'test:b'),
  1, 'and the scope''s own count is not raised by the refused claim'
);

select is(
  public.usage_claim('test_kind', 5, array['test:c'], array['day'], array[4]),
  false, 'a claim of several at once that does not fit is refused whole'
);
select is(
  public.usage_claim('other_kind', 1, array['test:a'], array['day'], array[1]),
  true, 'each kind of use is counted apart'
);

select is(
  (select period_start from public.usage_counters where kind = 'test_kind' and scope = 'test:all'),
  date_trunc('month', now() at time zone 'utc')::date,
  'a month''s count starts on the first of the month (UTC)'
);

select throws_ok(
  $$ select public.usage_claim('test_kind', 1, array['test:a'], array['week'], array[1]) $$,
  '22023', null, 'an unknown period is an error, not an allowed claim'
);

insert into public.usage_counters (kind, scope, period_start, used) values ('test_kind', 'test:old', date '2020-01-01', 7);
select cmp_ok(public.usage_forget(date '2021-01-01'), '>=', 1, 'old periods are forgotten');

select ok(
  not has_table_privilege('authenticated', 'public.usage_counters', 'select')
  and not has_table_privilege('anon', 'public.usage_counters', 'select')
  and not has_function_privilege('authenticated', 'public.usage_claim(text, integer, text[], text[], integer[])', 'execute')
  and not has_function_privilege('anon', 'public.usage_claim(text, integer, text[], text[], integer[])', 'execute')
  and not has_function_privilege('authenticated', 'public.usage_forget(date)', 'execute'),
  'browser roles cannot reach the counters or the functions'
);

select * from finish();
rollback;
