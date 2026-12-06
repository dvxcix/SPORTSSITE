-- Today's owner-requested 12-game refresh, eight additional paid sessions max.
-- Permanent hourly-capacity change was not applied. No counter reset or refund.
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
    -- The shared state lock above serializes this limit and counts ambiguous launches.
    if (
      select count(*) from public.browserbase_shared_budget_reservations r
      where r.project_id=p_project and r.nfl_public_pick_cutoff is not null
        and r.created_at>=date_trunc('day',now_at,'America/New_York')
    )>=12 and not (
      -- Urgent owner-requested refresh only: today's exact NFL slate.
      -- At most eight extra attempts, existing 300s timeout and owned batches.
      now_at >= '2026-12-06T17:00:00Z'::timestamptz
      and now_at < '2026-12-07T05:00:00Z'::timestamptz
      and p_timeout_seconds <= 300
      and (select count(*) from public.browserbase_shared_budget_reservations extra
        where extra.project_id=p_project and extra.nfl_public_pick_cutoff is not null
          and extra.created_at>=date_trunc('day',now_at,'America/New_York')) < 20
      and exists (
        select 1 from public.nba_source_cache batch
        where batch.key='nfl:browser:v1:public-batch:'||p_id::text
          and batch.expires_at>now_at
          and jsonb_typeof(batch.payload->'games')='array'
          and jsonb_array_length(batch.payload->'games') between 1 and 4
          and not exists (
            select 1 from jsonb_array_elements(batch.payload->'games') item
            where item->>'gameId' not in (
              '2026_13_WAS_TEN','2026_13_DET_ATL','2026_13_JAX_CHI','2026_13_CIN_CLE',
              '2026_13_GB_NO','2026_13_SF_NYG','2026_13_LAC_TB','2026_13_PHI_ARI',
              '2026_13_MIA_DEN','2026_13_CAR_MIN','2026_13_BUF_NE','2026_13_HOU_PIT')
              or item->>'gameId' is null
          )
      )
    ) then
      return jsonb_build_object('allowed',false,'reason','daily-session-limit');
    end if;
$new$;
begin
 select pg_get_functiondef(target) into before_def;
 if md5(before_def) <> '0ac4bfbbe06100b443950a043ef8a5fb' then raise exception 'Unexpected NFL public refresh baseline'; end if;
 if length(before_def)-length(replace(before_def,old_branch,'')) <> length(old_branch) then raise exception 'Expected one public quota branch'; end if;
 execute replace(before_def,old_branch,new_branch);
end $repair$;
