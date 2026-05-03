-- Knowledge-gap flow inserts rows with notifications.user_id = profile owner (any profile).
-- Older policies only allowed the three demo UUIDs, which broke AI Shadow nudges for seeded users.

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
  loop
    execute format('drop policy if exists %I on public.notifications', pol.policyname);
  end loop;
end$$;

create policy "notifications_demo_full_access"
  on public.notifications
  for all
  using (true)
  with check (true);
