-- Preserve account ownership, comparison-and-swap saves, launch destinations
-- and preference shape. Expand only the stable sportsbook choices.
create or replace function public.valid_member_research_preferences(p_value jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; seen text[]:='{}';
begin
  if p_value is null or pg_catalog.jsonb_typeof(p_value)<>'object' then return false;end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(p_value))<>4
    or not(p_value ?& array['version','launchPage','books','primaryBook'])
    or p_value->'version'<>'1'::jsonb or pg_catalog.jsonb_typeof(p_value->'launchPage')<>'string'
    or pg_catalog.jsonb_typeof(p_value->'books')<>'array' then return false;end if;
  if not(p_value->>'launchPage'=any(array[
    'feed','picks','sports','bookmarks','workspace','activity','missions','explore','community','leaderboard','messages','notifications',
    'court','nba-odds-board','nba-odds','nba-ladders','nba-movement','nba-first-basket','nba-cheatsheets','nba-trends','nba-tracking','nba-score','nba-slate','nba-dvp','nba-cross-market','nba-matchup','nba-availability','nba-games','nba-public',
    'sideline','nfl-odds-board','nfl-touchdowns','nfl-props','nfl-usage','nfl-tracking','nfl-team','nfl-all','nfl-custom','nfl-public','nfl-books','nfl-cheatsheets','nfl-matchup'
  ])) or pg_catalog.jsonb_array_length(p_value->'books')>28 then return false;end if;
  for item in select value from pg_catalog.jsonb_array_elements(p_value->'books') loop
    if pg_catalog.jsonb_typeof(item)<>'string' or not(item #>> '{}'=any(array[
      'fanduel','draftkings','betmgm','caesars','fanatics','betrivers','pinnacle','hardrock','ballybet','betparx','dkpredictions','unibet','rebet','stake','bet105','bovada','thescore','betway','onyx','betonline','fliff','pointsbet','888sport','kalshi','polymarket','novig','novigprotected','prophetx'
    ])) or (item #>> '{}')=any(seen) then return false;end if;
    seen:=pg_catalog.array_append(seen,item #>> '{}');
  end loop;
  if pg_catalog.cardinality(seen)=0 then return p_value->'primaryBook'='null'::jsonb;end if;
  return pg_catalog.jsonb_typeof(p_value->'primaryBook')='string' and p_value->>'primaryBook'=any(seen);
end $$;
