-- BestBook is a server-only additional source. No member reads raw provider
-- payloads through the Data API. Existing sports archives remain untouched.
create table public.bestbook_stream_lease (
  singleton boolean primary key default true check(singleton),
  owner uuid not null, expires_at timestamptz not null
);
create table public.bestbook_events (
  id text primary key check(length(id) between 1 and 200),
  league text not null check(league in ('nba','nfl','cbb','cfb','nhl')),
  game_date date not null, start_at timestamptz, payload jsonb not null,
  received_at timestamptz not null, live boolean not null default false,
  epoch uuid not null, seq bigint not null check(seq>=0)
);
create index bestbook_events_slate on public.bestbook_events(league,game_date);
create table public.bestbook_lines (
  event_id text not null references public.bestbook_events(id) on delete cascade,
  line_id text not null check(length(line_id) between 1 and 400),
  payload jsonb not null, observed_at timestamptz not null,
  changed_at timestamptz not null, first_observed_at timestamptz not null,
  opening_prices jsonb not null, primary key(event_id,line_id)
);
create table public.bestbook_line_history (
  id bigint generated always as identity primary key,
  event_id text not null references public.bestbook_events(id) on delete cascade,
  line_id text not null, observed_at timestamptz not null,
  epoch uuid not null, seq bigint not null, payload jsonb,
  opening_prices jsonb not null, first_observed_at timestamptz not null
);
create index bestbook_history_asof on public.bestbook_line_history(event_id,line_id,observed_at desc,id desc);
create index bestbook_history_time on public.bestbook_line_history(observed_at);
-- Prices are versioned per book/outcome, rather than copying every book on
-- each exchange tick. Clock/liquidity-only changes update the current quote;
-- only economic changes and withdrawals append price revisions.
create table public.bestbook_price_history (
  id bigint generated always as identity primary key,
  event_id text not null references public.bestbook_events(id) on delete cascade,
  line_id text not null, book text not null, side text not null,
  observed_at timestamptz not null, payload jsonb
);
create index bestbook_price_asof on public.bestbook_price_history(event_id,line_id,book,side,observed_at desc,id desc);
alter table public.bestbook_price_history enable row level security;
revoke all on public.bestbook_price_history from public,anon,authenticated;
grant all on public.bestbook_price_history to service_role;
grant usage,select on sequence public.bestbook_price_history_id_seq to service_role;
alter table public.bestbook_stream_lease enable row level security;
alter table public.bestbook_events enable row level security;
alter table public.bestbook_lines enable row level security;
alter table public.bestbook_line_history enable row level security;
revoke all on public.bestbook_stream_lease,public.bestbook_events,public.bestbook_lines,public.bestbook_line_history from public,anon,authenticated;
grant all on public.bestbook_stream_lease,public.bestbook_events,public.bestbook_lines,public.bestbook_line_history to service_role;
grant usage,select on sequence public.bestbook_line_history_id_seq to service_role;

create function public.claim_bestbook_stream(p_owner uuid) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  insert into bestbook_stream_lease(singleton,owner,expires_at)
  values(true,p_owner,clock_timestamp()+interval '295 seconds')
  on conflict(singleton) do update set owner=excluded.owner,expires_at=excluded.expires_at
  where bestbook_stream_lease.expires_at<=clock_timestamp();
  return found;
end $$;
create function public.release_bestbook_stream(p_owner uuid) returns void
language sql security invoker set search_path=public,pg_temp as $$
  update bestbook_stream_lease set expires_at=clock_timestamp() where singleton and owner=p_owner;
$$;

-- A single event frame is atomic. A partial frame may update known lines, but
-- only a complete snapshot can prove a whole line's withdrawal.
create function public.record_bestbook_frame(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_lines jsonb,p_removed jsonb default '[]',p_complete boolean default false
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  v_id text:=p_event->>'id'; v_start timestamptz; v_prior bestbook_events%rowtype;
  v_count integer; v_changed integer:=0; v_removed integer:=0;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  if p_seq<0 or p_received_at>clock_timestamp() or p_received_at<clock_timestamp()-interval '2 minutes'
     or coalesce(length(v_id),0) not between 1 and 200
     or coalesce(p_event->>'league','') not in ('nba','nfl','cbb','cfb','nhl')
     or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines)>15000
     or pg_column_size(p_lines)>25000000 or jsonb_typeof(p_removed) is distinct from 'array' or jsonb_array_length(p_removed)>15000
  then raise exception 'Invalid BestBook frame'; end if;
  if exists(select 1 from jsonb_array_elements(p_lines) l where l->>'event' is distinct from v_id or coalesce(length(l->>'id'),0) not between 1 and 400 or jsonb_typeof(l->'prices') is distinct from 'array' or jsonb_array_length(l->'prices')>100)
     or (select count(distinct l->>'id') from jsonb_array_elements(p_lines) l)<>jsonb_array_length(p_lines)
  then raise exception 'Invalid BestBook identities'; end if;
  v_start:=(p_event->>'start')::timestamptz;
  select * into v_prior from bestbook_events where id=v_id for update;
  if found then
    if v_prior.league<>p_event->>'league' or v_prior.game_date<>(p_event->>'date')::date
       or v_prior.payload->'away'->>'id' is distinct from p_event->'away'->>'id'
       or v_prior.payload->'home'->>'id' is distinct from p_event->'home'->>'id'
    then raise exception 'BestBook event identity changed'; end if;
    if v_prior.epoch=p_owner and v_prior.seq>p_seq then raise exception 'BestBook frame out of order'; end if;
    v_start:=least(v_start,v_prior.start_at);
  end if;
  insert into bestbook_events(id,league,game_date,start_at,payload,received_at,live,epoch,seq)
  values(v_id,p_event->>'league',(p_event->>'date')::date,v_start,p_event,p_received_at,p_live,p_owner,p_seq)
  on conflict(id) do update set start_at=excluded.start_at,payload=excluded.payload,
    received_at=greatest(bestbook_events.received_at,excluded.received_at),live=excluded.live,epoch=excluded.epoch,seq=excluded.seq;

  -- Record only line metadata here. Price history is independent per outcome.
  with incoming as (select l->>'id' as id,l as payload from jsonb_array_elements(p_lines) l)
  insert into bestbook_line_history(event_id,line_id,observed_at,epoch,seq,payload,opening_prices,first_observed_at)
    select v_id,i.id,p_received_at,p_owner,p_seq,i.payload-'prices','[]',
      coalesce(prior.first_observed_at,historical.first_observed_at,p_received_at)
    from incoming i left join bestbook_lines prior on prior.event_id=v_id and prior.line_id=i.id
    left join lateral (select h.first_observed_at from bestbook_line_history h where prior.line_id is null and h.event_id=v_id and h.line_id=i.id order by h.observed_at desc,h.id desc limit 1) historical on true
    where prior.payload-'prices' is distinct from i.payload-'prices';

  with incoming as (select l->>'id' as id,p as price from jsonb_array_elements(p_lines) l cross join lateral jsonb_array_elements(l->'prices') p)
  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,i.id,i.price->>'book',i.price->>'side',p_received_at,i.price
    from incoming i left join bestbook_lines old on old.event_id=v_id and old.line_id=i.id
    left join lateral(select p as price from jsonb_array_elements(old.payload->'prices') p where p->>'book'=i.price->>'book' and p->>'side'=i.price->>'side' limit 1) prior on true
    where prior.price-ARRAY['since','book_ts','size'] is distinct from i.price-ARRAY['since','book_ts','size'];
  get diagnostics v_changed=row_count;

  -- A complete line payload proves the removal of one of its book outcomes.
  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,old.line_id,p->>'book',p->>'side',p_received_at,null from bestbook_lines old
    cross join lateral jsonb_array_elements(old.payload->'prices') p
    join jsonb_array_elements(p_lines) incoming on incoming->>'id'=old.line_id
    where old.event_id=v_id and not exists(select 1 from jsonb_array_elements(incoming->'prices') current_price where current_price->>'book'=p->>'book' and current_price->>'side'=p->>'side');

  insert into bestbook_lines(event_id,line_id,payload,observed_at,changed_at,first_observed_at,opening_prices)
    select v_id,l->>'id',l,p_received_at,p_received_at,
      coalesce((select h.first_observed_at from bestbook_line_history h where h.event_id=v_id and h.line_id=l->>'id' order by h.observed_at desc,h.id desc limit 1),p_received_at),
      coalesce((select jsonb_agg(first_price.payload || jsonb_build_object('observed_at',first_price.observed_at)) from (select distinct on(h.book,h.side) h.payload,h.observed_at from bestbook_price_history h where h.event_id=v_id and h.line_id=l->>'id' and h.payload is not null order by h.book,h.side,h.observed_at,h.id) first_price),l->'prices')
    from jsonb_array_elements(p_lines) l
  on conflict(event_id,line_id) do update set
    observed_at=excluded.observed_at,
    changed_at=case when exists(select 1 from bestbook_price_history h where h.event_id=v_id and h.line_id=excluded.line_id and h.observed_at=p_received_at) or bestbook_lines.payload-'prices' is distinct from excluded.payload-'prices' then excluded.changed_at else bestbook_lines.changed_at end,
    opening_prices=excluded.opening_prices,payload=excluded.payload;
  get diagnostics v_count=row_count;
  with deleted as (
    delete from bestbook_lines old where old.event_id=v_id and (
      exists(select 1 from jsonb_array_elements_text(p_removed) rid where rid=old.line_id)
      or p_complete and not exists(select 1 from jsonb_array_elements(p_lines) l where l->>'id'=old.line_id)
    ) returning *
  ), price_removed as (
    insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
      select v_id,d.line_id,p->>'book',p->>'side',p_received_at,null from deleted d cross join lateral jsonb_array_elements(d.payload->'prices') p returning id
  ) insert into bestbook_line_history(event_id,line_id,observed_at,epoch,seq,payload,opening_prices,first_observed_at)
    select v_id,line_id,p_received_at,p_owner,p_seq,null,'[]',first_observed_at from deleted;
  get diagnostics v_removed=row_count;
  return jsonb_build_object('observed',v_count,'changed',v_changed,'removed',v_removed);
end $$;

create function public.read_bestbook_lines(p_event_id text,p_before timestamptz default null,p_book text default null,p_type text default null)
returns table(payload jsonb,observed_at timestamptz,changed_at timestamptz,first_observed_at timestamptz,opening_prices jsonb)
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_before is null then
    return query select l.payload,l.observed_at,l.changed_at,l.first_observed_at,l.opening_prices
      from bestbook_lines l where l.event_id=p_event_id
      and (p_type is null or l.payload->>'type'=p_type)
      and (p_book is null or exists(select 1 from jsonb_array_elements(l.payload->'prices') p where p->>'book'=p_book));
  else
    -- Include withdrawal revisions before selecting the latest line. Filtering
    -- null payloads first would silently revive a removed quote in an archive.
    return query with latest as (
      select distinct on(h.line_id) h.* from bestbook_line_history h
      where h.event_id=p_event_id and h.observed_at<p_before
      order by h.line_id,h.observed_at desc,h.id desc
    ) select h.payload || jsonb_build_object('prices',prices.payload),greatest(h.observed_at,prices.changed_at),greatest(h.observed_at,prices.changed_at),h.first_observed_at,openings.payload
      from latest h
      join lateral (select jsonb_agg(p.payload) filter(where p.payload is not null) as payload,max(p.observed_at) as changed_at from (
        select distinct on(p.book,p.side) p.payload,p.observed_at from bestbook_price_history p where p.event_id=p_event_id and p.line_id=h.line_id and p.observed_at<p_before and (p_book is null or p.book=p_book) order by p.book,p.side,p.observed_at desc,p.id desc
      ) p) prices on prices.payload is not null
      join lateral (select jsonb_agg(p.payload || jsonb_build_object('observed_at',p.observed_at)) as payload from (
        select distinct on(p.book,p.side) p.payload,p.observed_at from bestbook_price_history p where p.event_id=p_event_id and p.line_id=h.line_id and p.observed_at<p_before and p.payload is not null and (p_book is null or p.book=p_book) order by p.book,p.side,p.observed_at,p.id
      ) p) openings on true
      where h.payload is not null and (p_type is null or h.payload->>'type'=p_type);
  end if;
end $$;

revoke all on function public.claim_bestbook_stream(uuid),public.release_bestbook_stream(uuid),public.record_bestbook_frame(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb,boolean),public.read_bestbook_lines(text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.claim_bestbook_stream(uuid),public.release_bestbook_stream(uuid),public.record_bestbook_frame(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb,boolean),public.read_bestbook_lines(text,timestamptz,text,text) to service_role;

-- One JSON result avoids PostgREST's row cap silently truncating an event.
create function public.read_bestbook_event(p_event_id text,p_before timestamptz default null,p_book text default null,p_type text default null)
returns jsonb language sql security invoker set search_path=public,pg_temp as $$
  select jsonb_build_object('lines',coalesce(jsonb_agg(jsonb_build_object(
    'payload',case when p_book is null then l.payload else jsonb_set(l.payload,'{prices}',coalesce((select jsonb_agg(p) from jsonb_array_elements(l.payload->'prices') p where p->>'book'=p_book),'[]')) end,
    'observed_at',l.observed_at,'changed_at',l.changed_at,'first_observed_at',l.first_observed_at,
    'opening_prices',case when p_book is null then l.opening_prices else coalesce((select jsonb_agg(p) from jsonb_array_elements(l.opening_prices) p where p->>'book'=p_book),'[]') end
  ) order by l.payload->>'id'),'[]')) from read_bestbook_lines(p_event_id,p_before,p_book,p_type) l;
$$;
create function public.heartbeat_bestbook_stream(p_owner uuid,p_live boolean) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_count integer;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  update bestbook_events set received_at=clock_timestamp(),live=p_live where epoch=p_owner;
  get diagnostics v_count=row_count;return v_count;
end $$;
revoke all on function public.read_bestbook_event(text,timestamptz,text,text),public.heartbeat_bestbook_stream(uuid,boolean) from public,anon,authenticated;
grant execute on function public.read_bestbook_event(text,timestamptz,text,text),public.heartbeat_bestbook_stream(uuid,boolean) to service_role;

create function public.read_bestbook_price_history(p_event_id text,p_line_id text,p_before timestamptz default null,p_after timestamptz default null,p_book text default null)
returns jsonb language sql security invoker set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('at',h.observed_at,'removed',h.payload is null,'prices',case when h.payload is null then '[]'::jsonb else jsonb_build_array(h.payload) end) order by h.observed_at,h.id),'[]') from (
    select id,observed_at,payload from bestbook_price_history p where p.event_id=p_event_id and p.line_id=p_line_id and (p_book is null or p.book=p_book) and p.observed_at<coalesce(p_before,clock_timestamp()) and (p_after is null or p.observed_at>=p_after)
    union all
    select id,observed_at,null from bestbook_line_history h where h.event_id=p_event_id and h.line_id=p_line_id and h.payload is null and h.observed_at<coalesce(p_before,clock_timestamp()) and (p_after is null or h.observed_at>=p_after)
    order by observed_at desc,id desc limit 240
  ) h;
$$;
revoke all on function public.read_bestbook_price_history(text,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.read_bestbook_price_history(text,text,timestamptz,timestamptz,text) to service_role;
