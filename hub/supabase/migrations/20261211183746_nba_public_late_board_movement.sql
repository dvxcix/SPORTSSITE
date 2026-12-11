-- One automatic second observation for any late-listed competitive NBA game.
-- No opt-in, historical replay, quota increase or context change is required.
do $preflight$
begin
  if md5(pg_get_functiondef('public.nba_pregame_pick_admission_due(bigint[],timestamptz)'::regprocedure)) <> 'c15a5325b4ad66da86a2b4e6e5f5958e' then
    raise exception 'NBA public admission changed; review before applying';
  end if;
end $preflight$;

CREATE OR REPLACE FUNCTION public.nba_public_movement_checkpoints(p_game_ids bigint[], p_now timestamptz DEFAULT now())
RETURNS TABLE(game_id bigint, checkpoint_at timestamptz)
LANGUAGE sql STABLE SET search_path TO '' AS $movement$
  with requested as materialized (
    select distinct id from unnest(p_game_ids) wanted(id)
    where cardinality(p_game_ids) between 1 and 100 and id>0
  ), games as materialized (
    select g.id,g.game_date,g.payload,
      public.nba_phase_cutoff(g.id,public.sports_verified_start(coalesce(g.payload->>'datetime',g.payload->>'status'))) as tip
    from public.nba_games g join requested r on r.id=g.id
    where coalesce(g.payload->>'status_state','unknown') in ('scheduled','unknown')
      and coalesce(g.payload->>'period','0')='0'
      and coalesce(g.payload->>'postponed','false')<>'true'
      and coalesce(g.payload->>'status','') !~* '^(postponed|cancelled|canceled|suspended|final)'
  )
  select wanted.id, case when g.tip>p_now+interval '330 seconds'
      and c.observations=1 and c.first_at>=g.tip-interval '1 hour'
      and c.first_at+interval '15 minutes'<g.tip-interval '330 seconds'
    then c.first_at+interval '15 minutes' else null end
  from requested wanted left join games g on g.id=wanted.id
  left join lateral (
    select count(*) observations,min(samples.captured_at) first_at from (
      select p.captured_at from public.nba_public_captures p
      where p.game_id=g.id and p.game_date=g.game_date and p.captured_at<=p_now
        and p.captured_at<g.tip
        and p.snapshot->>'complete'='true' and p.snapshot->>'unmatched'='0'
        and p.snapshot->>'gameId'=g.id::text and p.snapshot->>'continuityVersion'='1'
        and p.snapshot->>'normalizationVersion' in ('nba-public-v2','nba-public-v3','nba-public-v4','nba-public-v5')
        and jsonb_array_length(case when jsonb_typeof(p.snapshot->'rows')='array' then p.snapshot->'rows' else '[]'::jsonb end)>0
      order by p.captured_at desc limit 2
    ) samples
  ) c on true;
$movement$;
REVOKE ALL ON FUNCTION public.nba_public_movement_checkpoints(bigint[],timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nba_public_movement_checkpoints(bigint[],timestamptz) TO service_role;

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
    select timed.*, least(tip,recovery_end) as recovery_stop,
      greatest(recovery_start,least(tip,recovery_end)-interval '30 minutes') as near_tip,
      m.checkpoint_at as movement_checkpoint
    from timed left join public.nba_public_movement_checkpoints(p_games,p_now) m on m.game_id=timed.id
  ), valid as (
    select id,tip, case when recovery_start<=p_now and recovery_end>recovery_start
        and recovery_end-recovery_start<=interval '24 hours' and p_now<recovery_stop
      then date_bin(case when p_now>=near_tip then interval '5 minutes' else interval '15 minutes' end,
        p_now,case when p_now>=near_tip then near_tip else recovery_start end)
      when movement_checkpoint<=p_now then movement_checkpoint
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
