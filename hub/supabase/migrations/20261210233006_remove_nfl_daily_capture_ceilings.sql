-- Owner-authorized removal of arbitrary NFL project-wide daily capture ceilings.
-- Preserve per-game cadence, owned batches, kickoff/archive guards, usage accounting and single-session lifecycle.
do $repair$
declare
  before_sql text;
  old_block text := $old$  elsif nfl_public_pick_cutoff is not null then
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
          and extra.created_at>=date_trunc('day',now_at,'America/New_York')) < (case when now_at >= '2026-12-07T00:45:00Z'::timestamptz and now_at < '2026-12-07T01:10:00Z'::timestamptz
 and exists (select 1 from public.nba_source_cache snf_batch
 where snf_batch.key='nfl:browser:v1:public-batch:'||p_id::text and snf_batch.expires_at>now_at
 and jsonb_typeof(snf_batch.payload->'games')='array'
 and jsonb_array_length(snf_batch.payload->'games')=1
 and snf_batch.payload->'games'->0->>'gameId'='2026_13_HOU_PIT')
 then 24 else (case when now_at >= '2026-12-06T20:30:00Z'::timestamptz
        and now_at < '2026-12-06T21:00:00Z'::timestamptz
        and exists (
          select 1 from public.nba_source_cache late_batch
          where late_batch.key='nfl:browser:v1:public-batch:'||p_id::text
            and late_batch.expires_at>now_at
            and jsonb_typeof(late_batch.payload->'games')='array'
            and jsonb_array_length(late_batch.payload->'games') between 1 and 4
            and not exists (
              select 1 from jsonb_array_elements(late_batch.payload->'games') late_item
              where late_item->>'gameId' is null or late_item->>'gameId' not in (
                '2026_13_MIA_DEN','2026_13_PHI_ARI','2026_13_BUF_NE','2026_13_CAR_MIN','2026_13_HOU_PIT')
            )
        ) then 24 else 20 end) end)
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
  elsif nfl_fanduel_cutoff is not null then
    if (
      select count(*) from public.browserbase_shared_budget_reservations r
      where r.project_id=p_project and r.nfl_fanduel_cutoff is not null
        and r.created_at>=date_trunc('day',now_at,'America/New_York')
    )>=16 and not (
      p_timeout_seconds<=450
      and now_at>='2026-11-22T23:45:00Z'::timestamptz
      and now_at<'2026-11-23T01:12:00Z'::timestamptz
      and (select count(*) from public.browserbase_shared_budget_reservations one_extra
        where one_extra.project_id=p_project and one_extra.nfl_fanduel_cutoff is not null
          and one_extra.created_at>=date_trunc('day',now_at,'America/New_York'))<17
      and exists (select 1 from public.nba_source_cache batch
        where batch.key='nfl:browser:v1:fanduel-batch:'||p_id::text
          and batch.expires_at>now_at
          and jsonb_typeof(batch.payload->'games')='array'
          and jsonb_array_length(batch.payload->'games')=1
          and batch.payload->'games'->0->>'gameId'='2026_11_MIN_SF')
    ) then
      return jsonb_build_object('allowed',false,'reason','daily-session-limit');
    end if;
$old$;
  new_block text := $new$  elsif nfl_public_pick_cutoff is not null or nfl_fanduel_cutoff is not null then
    -- Owner-authorized: eligible NFL captures are not subject to a project-wide
    -- daily launch count. Owned batch, per-game due slot, timeout, concurrency,
    -- source-time and kickoff/archive checks remain mandatory above and below.
    null;
$new$;
begin
  before_sql := pg_get_functiondef('public.apply_browserbase_shared_budget(text,uuid,uuid,integer,numeric,bigint,timestamptz,uuid,bigint[])'::regprocedure);
  if array_length(string_to_array(before_sql,old_block),1) <> 2 then
    raise exception 'NFL quota source changed; aborting repair';
  end if;
  execute replace(before_sql,old_block,new_block);
end
$repair$;
