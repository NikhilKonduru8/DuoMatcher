-- Enhanced profiles with more detailed bios and persona data
-- Also adds profile_nudges table for AI knowledge gap notifications

-- ---------------------------------------------------------------------------
-- profile_nudges — notifications when AI Shadow couldn't answer questions
-- ---------------------------------------------------------------------------
create table if not exists public.profile_nudges (
  id uuid primary key default gen_random_uuid(),
  target_profile_id uuid not null references public.profiles (id) on delete cascade,
  from_user_id uuid not null references public.profiles (id) on delete cascade,
  topics text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists profile_nudges_target_idx on public.profile_nudges (target_profile_id);

comment on table public.profile_nudges is
  'Tracks when someone skipped a profile because the AI Shadow couldn''t answer their question. Used to prompt users to add more info.';

-- RLS for profile_nudges
alter table public.profile_nudges enable row level security;

create policy "nudges_insert_all"
  on public.profile_nudges for insert
  with check (true);

create policy "nudges_select_own"
  on public.profile_nudges for select
  using (
    target_profile_id in (
      '11111111-1111-4111-8111-111111111101'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '33333333-3333-4333-8333-333333333303'::uuid
    )
  );

-- Add liked status to match_status enum if not exists
do $$
begin
  if not exists (select 1 from pg_enum where enumlabel = 'liked' and enumtypid = 'public.match_status'::regtype) then
    alter type public.match_status add value 'liked';
  end if;
end$$;

-- ---------------------------------------------------------------------------
-- Update demo profiles with richer persona data
-- ---------------------------------------------------------------------------
update public.profiles
set persona_context = jsonb_build_object(
  'bio', 'Hey there! I''m a product designer who believes the best ideas come from late-night conversations and early morning hikes. Currently obsessed with the intersection of AI and human connection. When I''m not designing, you''ll find me exploring coffee shops, attempting to cook new recipes (with varying success), or getting lost in a good podcast. Looking for someone who appreciates deep conversations but also knows when to just enjoy comfortable silence.',
  'age', 26,
  'location', 'San Francisco, CA',
  'facts', array['Speaks 3 languages', 'Morning person', 'Amateur chef', 'Podcast addict'],
  'topics', array['AI & technology', 'Philosophy', 'Travel', 'Cooking'],
  'interests', array['Hiking', 'Coffee', 'Photography', 'Reading', 'Yoga']
),
is_verified = true
where id = '11111111-1111-4111-8111-111111111101';

update public.profiles
set persona_context = jsonb_build_object(
  'bio', 'Software engineer by day, DJ by night. I moved to SF from Atlanta two years ago and I''m still finding hidden gems around the city. I believe music is the universal language - whether it''s deep house at 2am or jazz over Sunday brunch. Big fan of spontaneous road trips, trying new restaurants, and having those conversations that make you lose track of time. Looking for someone who''s down for adventure but also values genuine connection.',
  'age', 28,
  'location', 'San Francisco, CA',
  'facts', array['Night owl', 'Vinyl collector', 'Foodie', 'Dog dad to a husky named Luna'],
  'topics', array['Music production', 'Tech startups', 'Food & restaurants', 'Travel'],
  'interests', array['DJing', 'Cooking', 'Hiking', 'Photography', 'Gaming']
),
is_verified = true
where id = '22222222-2222-4222-8222-222222222202';

update public.profiles
set persona_context = jsonb_build_object(
  'bio', 'Data scientist who runs marathons for fun (yes, really!). Originally from Lagos, now calling Oakland home. I love diving deep into datasets during the week and exploring nature trails on weekends. Firm believer that the best stories come from stepping outside your comfort zone. Currently training for my 5th marathon while trying to perfect my jollof rice recipe. Looking for someone who appreciates ambition, loves to laugh, and isn''t afraid to be their authentic self.',
  'age', 30,
  'location', 'Oakland, CA',
  'facts', array['Ran 4 marathons', 'Data nerd', 'Home cook', 'Early riser'],
  'topics', array['Running & fitness', 'Data science', 'African cuisine', 'Personal growth'],
  'interests', array['Running', 'Cooking', 'Reading', 'Hiking', 'Board games']
),
is_verified = true
where id = '33333333-3333-4333-8333-333333333303';
