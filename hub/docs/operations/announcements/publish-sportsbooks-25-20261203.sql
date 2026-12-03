-- PREVIEW ONLY: owner approval has not been received. Do not execute yet.
-- After approval, deploy the exact reviewed assets/source to main and verify
-- production hashes. Set slipsurge.approved_announcement to the ID below in
-- the same session, then execute this one data publication transaction.
-- No migration replay, earlier entry update or dismissal reset.
begin;
do $guard$
begin
  if current_setting('slipsurge.approved_announcement',true) is distinct from
     'f87a245a-0d6d-4848-b721-80438da010fe' then
    raise exception 'Owner approval and live asset verification are required.';
  end if;
  if exists(select 1 from public.changelog_entries
    where title='25+ sportsbooks. One board.' and id<>'f87a245a-0d6d-4848-b721-80438da010fe'::uuid) then
    raise exception 'Another announcement has this title; inspect before publishing.';
  end if;
end
$guard$;
insert into public.changelog_entries(id,title,description,how_to_use,screenshot_urls,audience_tier,is_active,created_by)
values(
 'f87a245a-0d6d-4848-b721-80438da010fe',
 '25+ sportsbooks. One board.',
 E'SlipSurge now tracks lines from more than 25 books and exchanges.\nFanDuel and DraftKings to Pinnacle, Kalshi and Polymarket.\nMore are on the way.',
 E'Open an Odds Board\nFrom The Court (NBA) or The Sideline (NFL), choose Odds Board, then pick your game and market.\n\nChoose your sportsbook\nUse Sportsbook to switch books and see their available prices and milestones. Availability varies by game and market.',
 array['/images/changelog/sportsbooks-25-20261203.gif'],'all',true,null
) on conflict(id) do nothing;
do $verify$
begin
 if not exists(select 1 from public.changelog_entries
   where id='f87a245a-0d6d-4848-b721-80438da010fe'::uuid
   and title='25+ sportsbooks. One board.'
   and description=E'SlipSurge now tracks lines from more than 25 books and exchanges.\nFanDuel and DraftKings to Pinnacle, Kalshi and Polymarket.\nMore are on the way.'
   and how_to_use=E'Open an Odds Board\nFrom The Court (NBA) or The Sideline (NFL), choose Odds Board, then pick your game and market.\n\nChoose your sportsbook\nUse Sportsbook to switch books and see their available prices and milestones. Availability varies by game and market.'
   and screenshot_urls=array['/images/changelog/sportsbooks-25-20261203.gif']
   and audience_tier='all' and is_active and created_by is null) then
   raise exception 'Existing announcement does not match the reviewed release.';
 end if;
end
$verify$;
commit;
select id,title,audience_tier,is_active,created_at,screenshot_urls
from public.changelog_entries where id='f87a245a-0d6d-4848-b721-80438da010fe'::uuid;
