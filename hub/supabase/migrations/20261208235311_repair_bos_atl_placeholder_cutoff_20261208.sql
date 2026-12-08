-- One-off correction of NBA Cup midnight placeholder, verified against NBA.com game 0022601229 and State Farm Arena.
-- Correct scheduled start: 2026-12-09 00:00 UTC. No observation timestamps or payloads are changed.
do $$
declare g record; changed integer;
begin
 perform pg_advisory_xact_lock(81051,25173183);
 select * into g from public.nba_games where id=25173183 for update;
 if clock_timestamp()>='2026-12-09T00:00:00Z'::timestamptz then raise exception 'Real tipoff passed; correction requires separate archive review'; end if;
 if g.id is null or g.game_date<>'2026-12-08'::date or g.home_team_id<>1 or g.visitor_team_id<>2 or g.payload->>'status_state'<>'scheduled' or (g.payload->>'datetime')::timestamptz<>'2026-12-09T00:00:00Z'::timestamptz or coalesce((g.payload->>'period')::int,0)<>0 or coalesce((g.payload->>'home_team_score')::int,0)<>0 or coalesce((g.payload->>'visitor_team_score')::int,0)<>0 then raise exception 'BOS ATL schedule preflight mismatch'; end if;
 if not exists(select 1 from public.nba_odds_phase_games where game_id=25173183 and tipoff_at='2026-12-08T05:00:00Z') or exists(select 1 from public.nba_pregame_research where game_id=25173183 and tipoff_at<>'2026-12-08T05:00:00Z') then raise exception 'Unexpected cutoff state'; end if;
 insert into public.nba_source_cache(key,payload,fetched_at,expires_at) values('operations:bos-atl-cutoff-repair:20261208',jsonb_build_object('reason','Provider midnight placeholder; actual NBA Cup game has not started','officialUrl','https://www.nba.com/game/0022601229','officialVenueUrl','https://www.statefarmarena.com/events/detail/hawks-vs-celtics-8','game',to_jsonb(g),'phase',(select to_jsonb(p) from public.nba_odds_phase_games p where game_id=25173183),'researchBefore',(select jsonb_agg(jsonb_build_object('resource',resource,'version',version,'tipoff_at',tipoff_at,'observed_at',observed_at,'stored_at',stored_at,'payload_md5',md5(payload::text))) from public.nba_pregame_research where game_id=25173183)),clock_timestamp(),'2036-12-09'::timestamptz);
 update public.nba_odds_phase_games set tipoff_at='2026-12-09T00:00:00Z',updated_at=clock_timestamp() where game_id=25173183 and tipoff_at='2026-12-08T05:00:00Z';
 get diagnostics changed=row_count; if changed<>1 then raise exception 'Phase correction count mismatch'; end if;
 update public.nba_pregame_research set tipoff_at='2026-12-09T00:00:00Z' where game_id=25173183 and tipoff_at='2026-12-08T05:00:00Z';
 if public.nba_phase_cutoff(25173183,'2026-12-09T00:00:00Z')<>'2026-12-09T00:00:00Z'::timestamptz then raise exception 'Cutoff verification failed'; end if;
end $$;

