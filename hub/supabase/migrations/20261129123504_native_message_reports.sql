-- The existing moderation queue also accepts reports for individual messages.
alter table public.reports
  drop constraint reports_target_type_check,
  add constraint reports_target_type_check check (
    target_type in ('post', 'user', 'comment', 'group', 'page', 'event', 'blog',
      'message', 'group_message', 'game_room_message')
  );

-- A member can report one message through the server, only after its scoped
-- read succeeds. Direct API writes cannot create private-message reports.
drop policy if exists reports_no_direct_message_insert on public.reports;
create policy reports_no_direct_message_insert on public.reports
  as restrictive for insert to anon, authenticated
  with check (target_type not in ('message', 'group_message', 'game_room_message'));
