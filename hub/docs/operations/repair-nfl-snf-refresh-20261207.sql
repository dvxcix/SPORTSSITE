-- Owner-requested HOU/PIT refresh: one remaining admission (23 -> 24).
-- Ends 01:10 UTC; exact one-game owned batch; 300s and kickoff guards unchanged.
set local lock_timeout='2s';
set local statement_timeout='10s';
do $repair$
declare target regprocedure := 'public.apply_browserbase_shared_budget(text,uuid,uuid,integer,numeric,bigint,timestamptz,uuid,bigint[])'::regprocedure;
 before_def text; old_ceiling text := $old$case when now_at >= '2026-12-06T20:30:00Z'::timestamptz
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
        ) then 24 else 20 end$old$; new_ceiling text := $new$case when now_at >= '2026-12-07T00:45:00Z'::timestamptz and now_at < '2026-12-07T01:10:00Z'::timestamptz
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
        ) then 24 else 20 end) end$new$;
begin
 select pg_get_functiondef(target) into before_def;
 if position(new_ceiling in before_def)>0 then return; end if;
 if md5(before_def)<>'f7b5f130568e947dc5f4e8a02756c9ec' then raise exception 'Live admission changed; abort'; end if;
 if (length(before_def)-length(replace(before_def,old_ceiling,'')))/length(old_ceiling)<>1 then raise exception 'Expected one ceiling'; end if;
 execute replace(before_def,old_ceiling,new_ceiling);
 if position(new_ceiling in pg_get_functiondef(target))=0 then raise exception 'Verification failed'; end if;
end $repair$;
