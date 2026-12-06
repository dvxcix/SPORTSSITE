-- One-off owner-requested 21:30 Berlin refresh, December 6, 2026.
-- Four additional public browser admissions maximum (20 -> 24 total).
-- Only the five remaining games, only 20:30-21:00 UTC, existing 300s cap.
-- Preserves counters, owned batches, earliest kickoff, archive and other sources.
set local lock_timeout='2s';
set local statement_timeout='10s';

do $repair$
declare
 target regprocedure := 'public.apply_browserbase_shared_budget(text,uuid,uuid,integer,numeric,bigint,timestamptz,uuid,bigint[])'::regprocedure;
 before_def text;
 new_ceiling text := $ceiling$case when now_at >= '2026-12-06T20:30:00Z'::timestamptz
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
        ) then 24 else 20 end$ceiling$;
begin
 select pg_get_functiondef(target) into before_def;
 if position(new_ceiling in before_def)>0 then return; end if;
 if md5(before_def)<>'7eeeba7e60796cfd2a0c0d6962822ad4' then
  raise exception 'NFL admission definition changed; review the live function before applying';
 end if;
 if (length(before_def)-length(replace(before_def,'< 20','')))/length('< 20')<>1 then
  raise exception 'Expected exactly one reviewed today-only session ceiling';
 end if;
 execute replace(before_def,'< 20','< ('||new_ceiling||')');
 if position(new_ceiling in pg_get_functiondef(target))=0 then
  raise exception 'NFL late-refresh allowance could not be verified';
 end if;
end
$repair$;
