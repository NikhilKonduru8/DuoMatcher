-- RLHF-style preference weights + audit trail for mindful rejection tuning.

alter table public.profiles
  add column if not exists algorithm_weights jsonb not null default '{
    "physical_proximity": 0.5,
    "shared_interests": 0.5,
    "career_alignment": 0.5,
    "lifestyle_vibe": 0.5
  }'::jsonb;

comment on column public.profiles.algorithm_weights is
  'Demo matching pillars (sum 2.0); updated from pass feedback for RLHF narrative.';

create table if not exists public.preference_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  rejected_profile_id uuid not null references public.profiles (id) on delete cascade,
  reason_tag text not null,
  previous_weights jsonb not null,
  new_weights jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists preference_logs_user_id_idx on public.preference_logs (user_id);
create index if not exists preference_logs_created_at_idx on public.preference_logs (created_at desc);

comment on table public.preference_logs is
  'Training-style audit log: each pass reason and weight transition for demos / future model training.';

alter table public.preference_logs enable row level security;

-- Extend demo UUID allowlist to USER_C (Sam) for profile / matches / notifications.
drop policy if exists "demo_profiles_update_verified" on public.profiles;
create policy "demo_profiles_update_verified"
  on public.profiles for update
  using (
    id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  )
  with check (
    id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

drop policy if exists "demo_matches_all" on public.matches;
create policy "demo_matches_all"
  on public.matches for all
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  )
  with check (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

drop policy if exists "demo_notifications_select" on public.notifications;
create policy "demo_notifications_select"
  on public.notifications for select
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

drop policy if exists "demo_notifications_insert" on public.notifications;
create policy "demo_notifications_insert"
  on public.notifications for insert
  with check (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

drop policy if exists "demo_notifications_update" on public.notifications;
create policy "demo_notifications_update"
  on public.notifications for update
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

create policy "demo_preference_logs_select"
  on public.preference_logs for select
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

create policy "demo_preference_logs_insert"
  on public.preference_logs for insert
  with check (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );
