-- Duo — The Weekly Drop (demo schema)
-- Core schema + RLS. Demo UUIDs are documented for single-screen user switching;
-- in production, remove demo policies and rely on auth.uid() only.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles
-- JSONB persona_context: stores structured "AI Shadow" facts + tone metadata.
-- Why JSONB: evolving LLM/persona fields without migrations; GIN index optional later.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  avatar_url text,
  is_verified boolean not null default false,
  persona_context jsonb not null default '{}'::jsonb,
  last_drop_at timestamptz
);

comment on column public.profiles.persona_context is
  'Structured persona facts for AI Shadow + future fine-tuning; JSONB allows schema flexibility.';

-- ---------------------------------------------------------------------------
-- matches
-- ---------------------------------------------------------------------------
create type public.match_status as enum ('pending', 'accepted', 'rejected');

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  status public.match_status not null default 'pending',
  created_at timestamptz not null default now(),
  constraint matches_no_self check (user_id <> target_id)
);

create index if not exists matches_user_id_idx on public.matches (user_id);
create index if not exists matches_target_id_idx on public.matches (target_id);

-- ---------------------------------------------------------------------------
-- match_feedback — mindful rejection reasons
-- Written for RLHF: future matching weights can learn from explicit human reasons
-- instead of only implicit "swipe" signals (reduces choice paralysis + ghosting).
-- ---------------------------------------------------------------------------
create table if not exists public.match_feedback (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  reason text not null,
  details text,
  created_at timestamptz not null default now()
);

comment on table public.match_feedback is
  'RLHF-oriented feedback: explicit pass reasons become supervised labels for future ranking/matching models.';

create index if not exists match_feedback_match_id_idx on public.match_feedback (match_id);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications (user_id);

-- ---------------------------------------------------------------------------
-- Realtime: expose profiles (is_verified) and notifications to clients
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.notifications;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Production intent: authenticated users only, scoped to auth.uid() = profile id.
-- Demo: two fixed UUIDs for Jenna''s single-browser walkthrough (replace in prod).
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.match_feedback enable row level security;
alter table public.notifications enable row level security;

-- Demo profile IDs (referenced from app env NEXT_PUBLIC_DEMO_USER_A / B)
-- 11111111-1111-4111-8111-111111111101 = USER_A (Nikhil — primary demo)
-- 22222222-2222-4222-8222-222222222202 = USER_B

-- PRODUCTION POLICIES (enable when profiles.id = auth.users.id is wired):
-- create policy "profiles_select_own" on public.profiles for select
--   to authenticated using (auth.uid() = id);
-- create policy "profiles_update_own" on public.profiles for update
--   to authenticated using (auth.uid() = id);

-- DEMO: read profiles for showcase (tighten to your cohort or auth in production)
create policy "demo_profiles_read"
  on public.profiles for select
  using (true);

create policy "demo_profiles_update_verified"
  on public.profiles for update
  using (
    id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  )
  with check (
    id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  );

-- matches: demo users can manage their rows
create policy "demo_matches_all"
  on public.matches for all
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  )
  with check (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  );

-- match_feedback: insert/select tied to match ownership (demo simplification: all for demo matches)
create policy "demo_feedback_insert"
  on public.match_feedback for insert
  with check (true);

create policy "demo_feedback_select"
  on public.match_feedback for select
  using (true);

-- notifications: demo users can read/insert their notifications
create policy "demo_notifications_select"
  on public.notifications for select
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  );

create policy "demo_notifications_insert"
  on public.notifications for insert
  with check (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  );

create policy "demo_notifications_update"
  on public.notifications for update
  using (
    user_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid
    )
  );

-- ---------------------------------------------------------------------------
-- Seed rows for local demo (idempotent)
-- ---------------------------------------------------------------------------
insert into public.profiles (id, full_name, avatar_url, is_verified, persona_context, last_drop_at)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Nikhil Konduru',
    '/profiles/nikhil-konduru.png',
    false,
    '{"bio":"Building thoughtful products. Always up for good coffee and a real conversation.","facts":["Based in the Bay","Weekend photographer"],"topics":["startups","design","music"]}'::jsonb,
    now() - interval '7 days'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'Jordan Lee',
    'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=800&h=800&fit=crop&q=80',
    false,
    '{"bio":"Engineer and occasional DJ.","facts":["Night owl","Into house music"],"topics":["music","startups"]}'::jsonb,
    now() - interval '7 days'
  ),
  (
    '33333333-3333-4333-8333-333333333303',
    'Sam Okonkwo',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=400&fit=crop',
    false,
    '{"bio":"Marathon runner, data nerd.","facts":["Training for Chicago marathon"],"topics":["running","data"]}'::jsonb,
    now() - interval '7 days'
  )
on conflict (id) do nothing;
