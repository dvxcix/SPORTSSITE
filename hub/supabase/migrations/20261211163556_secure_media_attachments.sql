-- Scoped security repair. No historical migration replay or product flags.
do $$ begin
  if exists (select 1 from storage.buckets where id='private-attachments' and public) then
    raise exception 'private-attachments must never be public';
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('private-attachments','private-attachments',false,8388608,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
create table public.media_attachments (
  id uuid primary key default gen_random_uuid(),
  -- Retain the original owner UUID for legacy files whose accounts were deleted.
  user_id uuid not null,
  kind text not null check (kind in ('messages','posts','stories')),
  storage_path text not null check (storage_path !~ '(^/|\.\.)'),
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp','image/gif','image/avif')),
  url text not null unique,
  legacy_path text unique,
  created_at timestamptz not null default now()
);
alter table public.media_attachments enable row level security;
revoke all on public.media_attachments from public, anon, authenticated;
grant all on public.media_attachments to service_role;
create index media_attachments_owner_idx on public.media_attachments(user_id);

-- All writes to the app's media buckets pass the authenticated image decoder.
-- Public avatar/banner reads and existing own-folder deletion stay unchanged.
drop policy if exists media_own_folder_insert on storage.objects;
drop policy if exists media_own_folder_update on storage.objects;
create policy validated_media_insert_only on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id not in ('media','private-attachments'));
create policy validated_media_update_only on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id not in ('media','private-attachments')) with check (bucket_id not in ('media','private-attachments'));

-- A legitimate forward receives its own attachment reference only after source access is verified.
create function private.forward_message_attachments() returns trigger
language plpgsql security definer set search_path='' as $$
declare source public.messages; asset public.media_attachments; old_url text; copied_id uuid; copied_url text;
begin
  if new.forwarded_from_id is null or coalesce(cardinality(new.media_urls),0)=0 then return new; end if;
  if auth.uid() is null or new.sender_id<>auth.uid() or not private.can_access_message(new.forwarded_from_id,auth.uid()) then
    raise exception 'Forward source unavailable' using errcode='42501';
  end if;
  select * into source from public.messages where id=new.forwarded_from_id and not is_deleted;
  if source.id is null then raise exception 'Forward source unavailable' using errcode='42501'; end if;
  foreach old_url in array new.media_urls loop
    if not (old_url=any(coalesce(source.media_urls,array[]::text[]))) then
      raise exception 'Forward source unavailable' using errcode='42501';
    end if;
    select * into asset from public.media_attachments where url=old_url and user_id=source.sender_id;
    if asset.id is not null then
      copied_id:=gen_random_uuid();
      copied_url:='https://www.slipsurge.com/api/attachments/'||new.sender_id||'/'||copied_id||'.'||substring(asset.url from '\.([a-z]+)$');
      insert into public.media_attachments(id,user_id,kind,storage_path,content_type,url)
        values(copied_id,new.sender_id,'messages',asset.storage_path,asset.content_type,copied_url);
      new.media_urls:=array_replace(new.media_urls,old_url,copied_url);
    end if;
  end loop;
  return new;
end $$;
revoke all on function private.forward_message_attachments() from public, anon, authenticated;
create trigger protect_forwarded_message_attachments before insert on public.messages
  for each row execute function private.forward_message_attachments();

-- Service-only, exact-reference rewrite for the individually verified Storage API copy.
create function public.migrate_media_attachment_references(attachment_id uuid, old_url text) returns void
language plpgsql security definer set search_path='' as $$
declare new_url text;
begin
  select url into strict new_url from public.media_attachments where id=attachment_id;
  if old_url not like 'https://hkldweedwnxartkfhror.supabase.co/storage/v1/object/public/media/%' then
    raise exception 'Unexpected legacy media URL';
  end if;
  update public.posts set media_urls=array_replace(media_urls,old_url,new_url) where media_urls @> array[old_url];
  update public.messages set media_urls=array_replace(media_urls,old_url,new_url) where media_urls @> array[old_url];
  update public.group_messages set media_urls=array_replace(media_urls,old_url,new_url) where media_urls @> array[old_url];
  update public.stories set media_url=new_url where media_url=old_url;
end $$;
revoke all on function public.migrate_media_attachment_references(uuid,text) from public,anon,authenticated;
grant execute on function public.migrate_media_attachment_references(uuid,text) to service_role;

create function public.pending_legacy_media_attachments() returns table(path text,content_type text)
language sql stable security definer set search_path='' as $$
 select name,metadata->>'mimetype' from storage.objects where bucket_id='media'
 and split_part(name,'/',1) in ('messages','posts','stories') order by name;
$$;
revoke all on function public.pending_legacy_media_attachments() from public,anon,authenticated;
grant execute on function public.pending_legacy_media_attachments() to service_role;
