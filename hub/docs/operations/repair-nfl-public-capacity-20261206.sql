-- Owner-authorized urgent NFL public picks recovery, 6 December 2026.
-- Only this existing public-source quota branch changes. No privilege, freeze,
-- lease, FanDuel, source timestamp, reservation debit or monitor changes.
set local lock_timeout='2s';
set local statement_timeout='10s';
do $repair$
declare
  target regprocedure := 'public.apply_browserbase_shared_budget(text,uuid,uuid,integer,numeric,bigint,timestamptz,uuid,bigint[])'::regprocedure;
  before_def text;
  old_branch text := $old$
  elsif nfl_public_pick_cutoff is not null then
    -- The shared state lock above serializes this limit and counts ambiguous launches.
    if (
      select count(*) from public.browserbase_shared_budget_reservations r
      where r.project_id=p_project and r.nfl_public_pick_cutoff is not null
        and r.created_at>=date_trunc('day',now_at,'America/New_York')
    )>=12 then
      return jsonb_build_object('allowed',false,'reason','daily-session-limit');
    end if;
$old$;
  new_branch text := $new$
  elsif nfl_public_pick_cutoff is not null then
    -- One initial and one retry per hour; four games per batch. Count each
    -- kickoff group separately and include tomorrow's baseline work. Per-game
    -- owned markers and earliest kickoff validation still control every launch.
    select greatest(12,least(384,48*coalesce(sum(ceil(batch.games::numeric/4)),0)::integer))
      into public_session_limit
      from (
        select count(*) games from public.nfl_schedule g
        where g.gameday >= (now_at at time zone 'America/New_York')::date
          and g.gameday < (now_at at time zone 'America/New_York')::date+2
          and g.gametime is not null
        group by g.gameday,g.gametime
      ) batch;
    -- The shared state lock serializes the limit and counts ambiguous launches.
    if (
      select count(*) from public.browserbase_shared_budget_reservations r
      where r.project_id=p_project and r.nfl_public_pick_cutoff is not null
        and r.created_at>=date_trunc('day',now_at,'America/New_York')
    )>=public_session_limit then
      return jsonb_build_object('allowed',false,'reason','daily-session-limit');
    end if;
$new$;
begin
  select pg_get_functiondef(target) into before_def;
  if md5(before_def) <> '0ac4bfbbe06100b443950a043ef8a5fb' then
    raise exception 'Unexpected NFL public capacity baseline';
  end if;
  if length(before_def)-length(replace(before_def,old_branch,'')) <> length(old_branch) then
    raise exception 'NFL public quota branch must match exactly once';
  end if;
  execute replace(before_def,old_branch,new_branch);
end $repair$;
