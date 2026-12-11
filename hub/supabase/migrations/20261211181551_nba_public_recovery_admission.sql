-- Individually reviewed repair. Preserve the shared ceiling, quotas, lease,
-- earliest tip and source evidence checks; recognize only a service opt-in.
do $preflight$
begin
  if md5(pg_get_functiondef('public.nba_pregame_pick_admission_due(bigint[],timestamptz)'::regprocedure)) <> 'f0918d42e1576d9bde5e69d0fbc5c120' then
    raise exception 'NBA public admission definition changed; review before applying';
  end if;
end $preflight$;

CREATE OR REPLACE FUNCTION public.nba_pregame_pick_admission_due(p_games bigint[], p_now timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $function$
  with upcoming as (
    select g.id, least((g.payload->>'datetime')::timestamptz, o.tipoff_at, f.tipoff_at) as tip
    from public.nba_games g
    left join public.nba_odds_phase_games o on o.game_id=g.id
    left join public.nba_pregame_research f on f.game_id=g.id and f.resource='board:v1' and f.version=1
    where g.id=any(p_games) and coalesce(g.payload->>'status_state','unknown') in ('scheduled','unknown')
  ), scoped as (
    select u.*, case when c.expires_at>p_now and c.payload->>'version'='1'
        and c.payload->>'gameId'=u.id::text
        and c.payload->>'startsAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'
        and c.payload->>'endsAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'
      then c.payload else '{}'::jsonb end as recovery
    from upcoming u left join public.nba_source_cache c on c.key='public-recovery:v1:'||u.id::text
  ), timed as (
    select *, (recovery->>'startsAt')::timestamptz as recovery_start,
      (recovery->>'endsAt')::timestamptz as recovery_end from scoped
  ), bounds as (
    select *, least(tip,recovery_end) as recovery_stop,
      greatest(recovery_start,least(tip,recovery_end)-interval '30 minutes') as near_tip from timed
  ), valid as (
    select id,tip, case when recovery_start<=p_now and recovery_end>recovery_start
        and recovery_end-recovery_start<=interval '24 hours' and p_now<recovery_stop
      then date_bin(case when p_now>=near_tip then interval '5 minutes' else interval '15 minutes' end,
        p_now,case when p_now>=near_tip then near_tip else recovery_start end)
      when tip<=p_now+interval '1 hour' then tip-interval '1 hour'
      when tip<=p_now+interval '4 hours' then tip-interval '4 hours'
      when tip<=p_now+interval '12 hours' then tip-interval '12 hours'
      else tip-interval '24 hours' end as checkpoint
    from bounds where tip>p_now and tip<=p_now+interval '24 hours'
  )
  select coalesce(cardinality(p_games) between 1 and 100
    and (select count(*) from valid)=cardinality(p_games)
    and exists (
      select 1 from valid v where not exists (
        select 1 from public.nba_public_captures c
        where c.game_id=v.id and c.captured_at between v.checkpoint and p_now
          and 4=(select count(distinct m->>'value')
            from jsonb_array_elements(case when jsonb_typeof(c.snapshot->'marketStates')='array'
              then c.snapshot->'marketStates' else '[]'::jsonb end) m
            where m->>'value' in ('points','rebounds','assists','threes')
              and m->>'status'='captured' and (m->>'rows')::integer>0
              and (m->>'observedAt')::timestamptz between v.checkpoint and p_now)
      )
    ),false)
$function$;
