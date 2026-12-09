-- Protect new phase boundaries without changing any archived boundary or fact.
-- Midnight Eastern is a provider date-only placeholder for these two leagues.
create function public.sports_start_is_valid(p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(isfinite(p_at) and date_trunc('second',p_at at time zone 'America/New_York')::time <> time '00:00:00',false)
$$;
revoke all on function public.sports_start_is_valid(timestamptz) from public,anon,authenticated;
grant execute on function public.sports_start_is_valid(timestamptz) to service_role;

create function public.sports_verified_start(p_value text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare stamp timestamptz;
begin
  if p_value is null or p_value !~ '^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$' then return null; end if;
  stamp:=p_value::timestamptz;
  return case when public.sports_start_is_valid(stamp) then stamp else null end;
exception when invalid_datetime_format or datetime_field_overflow then return null;
end $$;
revoke all on function public.sports_verified_start(text) from public,anon,authenticated;
grant execute on function public.sports_verified_start(text) to service_role;

create function public.guard_sports_phase_start()
returns trigger language plpgsql set search_path='' as $$
declare stamp timestamptz; dated date;
begin
  if tg_table_name='nfl_pregame_research' then
    if tg_op='UPDATE' and new.kickoff_at is not distinct from old.kickoff_at then return new; end if;
    stamp:=new.kickoff_at;
  else
    if tg_op='UPDATE' and new.tipoff_at is not distinct from old.tipoff_at then return new; end if;
    stamp:=new.tipoff_at;
  end if;
  if not public.sports_start_is_valid(stamp) then
    raise exception 'Unverified NBA/NFL start: midnight Eastern placeholder or invalid clock' using errcode='22023';
  end if;
  if tg_table_name<>'nfl_pregame_research' then
    select game_date into dated from public.nba_games where id=new.game_id;
    if dated is not null and (stamp at time zone 'America/New_York')::date<>dated then
      raise exception 'NBA scheduled date and start do not match' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_sports_phase_start() from public,anon,authenticated;
create trigger nba_phase_verified_start before insert or update of tipoff_at on public.nba_odds_phase_games
for each row execute function public.guard_sports_phase_start();
create trigger nba_research_verified_start before insert or update of tipoff_at on public.nba_pregame_research
for each row execute function public.guard_sports_phase_start();
create trigger nfl_research_verified_start before insert or update of kickoff_at on public.nfl_pregame_research
for each row execute function public.guard_sports_phase_start();

-- A browser can finish after kickoff. Guard the actual current/history writes
-- too; an earlier dispatch check is insufficient. No historical rows are edited.
create function public.nfl_public_snapshot_complete(p_snapshot jsonb)
returns boolean language sql immutable set search_path='' as $$
  select (p_snapshot->'invalidMarkets' is null or p_snapshot->'invalidMarkets'='[]'::jsonb)
    and not exists (
      select 1 from unnest(array['anytime_td','first_td','passing_yards','rushing_yards','receiving_yards','receptions'])required(market)
      where not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p_snapshot->'markets')='array' then p_snapshot->'markets' else '[]'::jsonb end)m
        where m->>'propType'=required.market
          and jsonb_array_length(case when jsonb_typeof(m->'players')='array' then m->'players' else '[]'::jsonb end)>0
      )
    )
$$;
revoke all on function public.nfl_public_snapshot_complete(jsonb) from public,anon,authenticated;
grant execute on function public.nfl_public_snapshot_complete(jsonb) to service_role;

create function public.nfl_public_capture_evidence(p_game_id text)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('captured_at',case when public.nfl_public_snapshot_complete(c.snapshot) then c.captured_at else null end)
  from public.nfl_pikkit_picks_current c where c.game_id=p_game_id
$$;
revoke all on function public.nfl_public_capture_evidence(text) from public,anon,authenticated;
grant execute on function public.nfl_public_capture_evidence(text) to service_role;

create function public.guard_nfl_public_capture_phase()
returns trigger language plpgsql set search_path='' as $$
declare scheduled timestamptz; cutoff timestamptz;
begin
  select case when s.gametime ~ '^([01]?\d|2[0-3]):[0-5]\d$' and s.gametime !~ '^0?0:00$'
    then (s.gameday::text||' '||s.gametime)::timestamp at time zone 'America/New_York' else null end
    into scheduled from public.nfl_schedule s where s.game_id=new.game_id for share;
  if not public.sports_start_is_valid(scheduled) then raise exception 'Verified NFL kickoff required' using errcode='22023'; end if;
  cutoff:=public.nfl_research_kickoff(new.game_id,scheduled);
  if new.captured_at is null or not isfinite(new.captured_at) or new.captured_at>clock_timestamp()
    or new.captured_at>=cutoff or clock_timestamp()>=cutoff
    or exists(select 1 from public.nfl_game_feeds f where f.game_id=new.game_id and f.reconciled=true
      and f.payload->'game'->>'status_state' in ('in_progress','final')) then
    raise exception 'NFL public capture is outside its verified pregame phase' using errcode='22023';
  end if;
  if tg_table_name='nfl_pikkit_picks_current' and tg_op='UPDATE'
    and public.nfl_public_snapshot_complete(old.snapshot) and not public.nfl_public_snapshot_complete(new.snapshot) then
    raise exception 'Incomplete NFL public capture cannot replace a complete observation' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function public.guard_nfl_public_capture_phase() from public,anon,authenticated;
create trigger nfl_public_current_phase before insert or update on public.nfl_pikkit_picks_current
for each row execute function public.guard_nfl_public_capture_phase();
create trigger nfl_public_history_phase before insert or update on public.nfl_pikkit_picks_snapshot_history
for each row execute function public.guard_nfl_public_capture_phase();

-- Evidence comes from durable, complete source observations, not success caches.
-- Bounded, indexed lookups; no raw snapshots are returned to the scheduler.
create function public.nba_public_capture_evidence(p_game_ids bigint[])
returns table(game_id bigint,captured_at timestamptz)
language plpgsql stable set search_path='' as $$
begin
  if cardinality(p_game_ids)>100 then raise exception 'Too many NBA capture scopes' using errcode='22023'; end if;
  return query
  select wanted.id,c.captured_at from unnest(p_game_ids) wanted(id)
  left join public.nba_games g on g.id=wanted.id
  left join lateral (
    select p.captured_at from public.nba_public_captures p
    where p.game_id=g.id and p.game_date=g.game_date and p.captured_at<=now()
      and p.captured_at<public.nba_phase_cutoff(g.id,public.sports_verified_start(coalesce(g.payload->>'datetime',g.payload->>'status')))
      and p.snapshot->>'complete'='true' and p.snapshot->>'unmatched'='0'
      and p.snapshot->>'gameId'=g.id::text
      and p.snapshot->>'continuityVersion'='1'
      and p.snapshot->>'normalizationVersion' in ('nba-public-v2','nba-public-v3','nba-public-v4','nba-public-v5')
      and jsonb_typeof(p.snapshot->'rows')='array' and jsonb_array_length(p.snapshot->'rows')>0
    order by p.captured_at desc limit 1
  ) c on true;
end $$;
revoke all on function public.nba_public_capture_evidence(bigint[]) from public,anon,authenticated;
grant execute on function public.nba_public_capture_evidence(bigint[]) to service_role;

create index if not exists nba_games_capture_watch_date on public.nba_games(game_date,id);
create index if not exists nfl_schedule_capture_watch_date on public.nfl_schedule(gameday,game_id);

-- Includes games with missing/placeholder clocks, independently of collector
-- eligibility. A corrected schedule never extends a persisted phase boundary.
create function public.read_public_pick_capture_health()
returns table(sport text,game_id text,game_date date,scheduled_at timestamptz,cutoff_at timestamptz,observed_at timestamptz,started boolean)
language sql stable set search_path='' as $$
  with dates as (select (now() at time zone 'America/New_York')::date today),
  nba as materialized (
    select g.*,case when (v.stamp at time zone 'America/New_York')::date=g.game_date then v.stamp else null end scheduled
    from public.nba_games g cross join dates d
    cross join lateral(select public.sports_verified_start(coalesce(g.payload->>'datetime',g.payload->>'status')) stamp)v
    where g.game_date between d.today and d.today+2
      and coalesce(g.payload->>'status_state','') not in ('postponed','cancelled','canceled','suspended')
      and coalesce(g.payload->>'status','') !~* '^(postponed|cancelled|canceled|suspended)'
      and coalesce(g.payload->>'postponed','false')<>'true'
  ), nfl as materialized (
    select s.*,case when s.gametime ~ '^([01]?\d|2[0-3]):[0-5]\d$' and s.gametime !~ '^0?0:00$'
      then (s.gameday::text||' '||s.gametime)::timestamp at time zone 'America/New_York' else null end scheduled
    from public.nfl_schedule s,dates d where s.gameday between d.today and d.today+2
  )
  select 'nba'::text,g.id::text,g.game_date,g.scheduled,
    least(g.scheduled,p.tipoff_at,r.tipoff_at),c.captured_at,
    coalesce(g.payload->>'status_state' in ('final','in_progress'),false)
      or coalesce(g.payload->>'status','') ~* '^final'
      or coalesce(g.payload->>'period','0') ~ '^[1-9][0-9]*$'
  from nba g left join public.nba_odds_phase_games p on p.game_id=g.id
  left join lateral(select min(x.tipoff_at) tipoff_at from public.nba_pregame_research x where x.game_id=g.id)r on true
  left join lateral public.nba_public_capture_evidence(array[g.id])c on true
  union all
  select 'nfl'::text,g.game_id,g.gameday,g.scheduled,least(g.scheduled,r.kickoff_at),
    case when c.captured_at<=now() and c.captured_at<least(g.scheduled,r.kickoff_at)
      and public.nfl_public_snapshot_complete(c.snapshot)
      then c.captured_at else null end,
    (g.away_score is not null and g.home_score is not null)
      or exists(select 1 from public.nfl_game_feeds f where f.game_id=g.game_id and f.reconciled=true
        and f.payload->'game'->>'status_state' in ('in_progress','final'))
  from nfl g left join public.nfl_pikkit_picks_current c on c.game_id=g.game_id
  left join lateral(select min(x.kickoff_at) kickoff_at from public.nfl_pregame_research x where x.game_id=g.game_id)r on true;
$$;
revoke all on function public.read_public_pick_capture_health() from public,anon,authenticated;
grant execute on function public.read_public_pick_capture_health() to service_role;
