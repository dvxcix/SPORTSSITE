-- Individually reviewed compatibility repair. No historical migration replay.
-- Preserve legacy in-flight batches and all existing role/ownership privileges.
set local lock_timeout='2s';
set local statement_timeout='10s';
do $guard$
begin
 if md5(pg_get_functiondef('public.nfl_public_pick_batch_cutoff(uuid,timestamptz)'::regprocedure))
   is distinct from 'c1c44494d68d37ff365610800c02fe2c' then
  raise exception 'Unexpected NFL public admission baseline';
 end if;
end $guard$;
create or replace function public.nfl_public_pick_batch_cutoff(p_id uuid,p_now timestamptz)
returns timestamptz language sql stable set search_path to ''
as $scope$
 with receipt as (
  select case when jsonb_typeof(c.payload->'games')='array' then c.payload->'games' else '[]'::jsonb end as games
  from public.nba_source_cache c
  where c.key='nfl:browser:v1:public-batch:'||p_id::text
   and c.fetched_at between p_now-interval '3 minutes' and p_now+interval '5 seconds' and c.expires_at>p_now
 ), members as (
  select g->>'gameId' game_id,g->>'key' marker_key,g->>'reservationId' marker_id
  from receipt b cross join lateral jsonb_array_elements(b.games) g
 ), clocks as (
  select g.game_id,m.key owned_marker,
   case when s.game_id is not null and s.gametime is not null then public.nfl_research_kickoff(s.game_id,null) end kickoff
  from members g left join public.nfl_schedule s on s.game_id=g.game_id
  left join public.nba_source_cache m on m.key=g.marker_key and (
   m.key in (
    'nfl:browser:v1:public:'||g.game_id||':day-before:0','nfl:browser:v1:public:'||g.game_id||':day-before:1',
    'nfl:browser:v1:public:'||g.game_id||':two-hours:0','nfl:browser:v1:public:'||g.game_id||':two-hours:1'
   ) or (
    m.payload->>'version'='1' and m.payload->>'attempt' in ('0','1')
    and m.payload->>'slot'='hourly-'||floor(extract(epoch from m.fetched_at)/3600)::bigint::text
    and m.key='nfl:browser:v1:public:'||g.game_id||':'||(m.payload->>'slot')||':'||(m.payload->>'attempt')
   )
  ) and m.payload->>'gameId'=g.game_id and m.payload->>'source'='public'
   and m.payload->>'reservationId'=g.marker_id
   and m.fetched_at between p_now-interval '4 minutes' and p_now+interval '5 seconds' and m.expires_at>p_now
 )
 select case when count(*) between 1 and 4 and count(distinct game_id)=count(*)
  and count(owned_marker)=count(*) and count(kickoff)=count(*)
  and min(kickoff)>p_now and max(kickoff)<=p_now+interval '24 hours' then min(kickoff) end
 from clocks
$scope$;
