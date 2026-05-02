-- Add gender field and create diverse profiles for matching
-- Men see women, women see men

-- ---------------------------------------------------------------------------
-- Add gender column to profiles
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists gender text;

-- Update RLS policies to allow all demo profiles
drop policy if exists "demo_profiles_update_verified" on public.profiles;
create policy "demo_profiles_update_all"
  on public.profiles for update
  using (true)
  with check (true);

drop policy if exists "demo_matches_all" on public.matches;
create policy "demo_matches_all"
  on public.matches for all
  using (true)
  with check (true);

drop policy if exists "demo_notifications_select" on public.notifications;
drop policy if exists "demo_notifications_insert" on public.notifications;
drop policy if exists "demo_notifications_update" on public.notifications;
drop policy if exists "demo_notifications_delete" on public.notifications;

create policy "demo_notifications_all"
  on public.notifications for all
  using (true)
  with check (true);

create policy "demo_notifications_delete"
  on public.notifications for delete
  using (true);

-- Add delete policy for profile_nudges
drop policy if exists "nudges_delete_all" on public.profile_nudges;
create policy "nudges_delete_all"
  on public.profile_nudges for delete
  using (true);

-- Add delete policy for match_feedback
drop policy if exists "demo_feedback_delete" on public.match_feedback;
create policy "demo_feedback_delete"
  on public.match_feedback for delete
  using (true);

-- ---------------------------------------------------------------------------
-- Update existing demo profiles with gender
-- Nikhil is male (primary demo user)
-- Jordan and Sam are female (so they see male matches when switched to)
-- ---------------------------------------------------------------------------
update public.profiles
set gender = 'male'
where id = '11111111-1111-4111-8111-111111111101';

update public.profiles
set gender = 'female',
    full_name = 'Jordan Taylor',
    avatar_url = 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=800&h=800&fit=crop&q=80',
    persona_context = jsonb_build_object(
      'bio', 'Software engineer by day, DJ by night. I moved to SF from Atlanta and fell in love with the startup energy. Music is my universal language - whether deep house or Sunday jazz. Looking for someone down for adventure and genuine connection.',
      'age', 28,
      'location', 'San Francisco, CA',
      'facts', array['Night owl', 'Vinyl collector', 'Foodie', 'Dog mom to a husky named Luna'],
      'topics', array['Music production', 'Tech startups', 'Food & restaurants', 'Travel'],
      'interests', array['DJing', 'Cooking', 'Hiking', 'Photography', 'Gaming']
    )
where id = '22222222-2222-4222-8222-222222222202';

update public.profiles
set gender = 'female',
    full_name = 'Samira Okonkwo',
    avatar_url = 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=800&h=800&fit=crop&q=80',
    persona_context = jsonb_build_object(
      'bio', 'Data scientist who runs marathons for fun (yes, really!). Originally from Lagos, now calling Oakland home. I love diving into datasets during the week and exploring nature trails on weekends. Looking for someone who appreciates ambition, loves to laugh, and is their authentic self.',
      'age', 30,
      'location', 'Oakland, CA',
      'facts', array['Ran 4 marathons', 'Data nerd', 'Home chef', 'Early riser'],
      'topics', array['Running & fitness', 'Data science', 'African cuisine', 'Personal growth'],
      'interests', array['Running', 'Cooking', 'Reading', 'Hiking', 'Board games']
    )
where id = '33333333-3333-4333-8333-333333333303';

-- ---------------------------------------------------------------------------
-- Add female profiles for male users to see
-- ---------------------------------------------------------------------------
insert into public.profiles (id, full_name, avatar_url, is_verified, gender, persona_context, last_drop_at)
values
  (
    '44444444-4444-4444-8444-444444444404',
    'Maya Chen',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'UX researcher by day, salsa dancer by night. I moved to SF from Seattle and fell in love with the weather and the startup energy. Passionate about designing products that actually help people. When I''m not conducting user interviews, you''ll find me at a dance studio, trying new ramen spots, or planning my next travel adventure.',
      'age', 27,
      'location', 'San Francisco, CA',
      'facts', array['Speaks Mandarin', 'Salsa instructor', 'Travel addict', 'Plant mom'],
      'topics', array['Design thinking', 'Latin dance', 'Asian cuisine', 'Travel stories'],
      'interests', array['Dancing', 'Traveling', 'Photography', 'Cooking', 'Yoga']
    ),
    now() - interval '5 days'
  ),
  (
    '55555555-5555-4555-8555-555555555505',
    'Sophia Rodriguez',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'Environmental lawyer fighting for climate justice. I believe in the power of both policy and personal action. Weekends are for farmers markets, hiking with my rescue dog Bella, and hosting dinner parties for friends. Looking for someone who cares about making the world better and knows how to have fun doing it.',
      'age', 29,
      'location', 'Berkeley, CA',
      'facts', array['Climate activist', 'Dog mom', 'Avid reader', 'Home chef'],
      'topics', array['Climate policy', 'Sustainable living', 'Books', 'Food & wine'],
      'interests', array['Hiking', 'Cooking', 'Reading', 'Volunteering', 'Wine tasting']
    ),
    now() - interval '4 days'
  ),
  (
    '66666666-6666-4666-8666-666666666606',
    'Aisha Patel',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'ER doctor who somehow still believes in work-life balance. When I''m not saving lives (humble brag), I''m probably at a comedy show, attempting pottery, or having brunch debates about which SF neighborhood has the best vibes. I value intelligence, humor, and someone who can handle my unpredictable schedule.',
      'age', 31,
      'location', 'San Francisco, CA',
      'facts', array['Emergency physician', 'Stand-up comedy fan', 'Amateur potter', 'Brunch enthusiast'],
      'topics', array['Medicine & health', 'Comedy', 'Art', 'City life'],
      'interests', array['Comedy shows', 'Pottery', 'Brunch', 'Museums', 'Pilates']
    ),
    now() - interval '3 days'
  ),
  (
    '77777777-7777-4777-8777-777777777707',
    'Emma Thompson',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'Startup founder building the future of remote work. Ex-Google, now running my own thing. I love the chaos of early-stage startups and the calm of morning yoga. Big believer that great conversations happen over good food. Looking for a partner in crime who''s ambitious but doesn''t take themselves too seriously.',
      'age', 28,
      'location', 'San Francisco, CA',
      'facts', array['YC founder', 'Ex-Google', 'Yoga devotee', 'Foodie'],
      'topics', array['Startups', 'Tech trends', 'Wellness', 'Entrepreneurship'],
      'interests', array['Yoga', 'Fine dining', 'Podcasts', 'Meditation', 'Tennis']
    ),
    now() - interval '6 days'
  ),
  (
    '88888888-8888-4888-8888-888888888808',
    'Zara Williams',
    'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'Music producer and DJ making waves in the Bay Area electronic scene. Originally from London, still can''t get enough of California sunshine. My perfect weekend involves vinyl hunting, beach sunsets, and late nights at underground venues. Seeking someone who appreciates good beats and better conversations.',
      'age', 26,
      'location', 'Oakland, CA',
      'facts', array['Music producer', 'Vinyl collector', 'British expat', 'Beach lover'],
      'topics', array['Electronic music', 'Music production', 'Vinyl culture', 'Nightlife'],
      'interests', array['DJing', 'Beach', 'Record shopping', 'Concerts', 'Fashion']
    ),
    now() - interval '2 days'
  ),
  (
    '99999999-9999-4999-8999-999999999909',
    'Lily Kim',
    'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'Architect designing sustainable buildings that don''t look like cardboard boxes. Korean-American with a deep love for both my cultures. Weekend mornings start with Korean bakery runs, afternoons are for sketching, and evenings are for trying whatever restaurant just opened. Looking for someone curious and kind.',
      'age', 30,
      'location', 'San Francisco, CA',
      'facts', array['Sustainable architect', 'Bilingual', 'Sketch artist', 'Foodie'],
      'topics', array['Architecture', 'Sustainability', 'Korean culture', 'Design'],
      'interests', array['Drawing', 'Architecture tours', 'Trying new restaurants', 'Museums', 'Baking']
    ),
    now() - interval '7 days'
  )
on conflict (id) do update set
  full_name = excluded.full_name,
  avatar_url = excluded.avatar_url,
  gender = excluded.gender,
  persona_context = excluded.persona_context,
  last_drop_at = excluded.last_drop_at;

-- ---------------------------------------------------------------------------
-- Add male profiles for female users to see (in addition to existing 3)
-- ---------------------------------------------------------------------------
insert into public.profiles (id, full_name, avatar_url, is_verified, gender, persona_context, last_drop_at)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Marcus Johnson',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=800&fit=crop&q=80',
    false,
    'male',
    jsonb_build_object(
      'bio', 'Venture capitalist who actually likes meeting founders (not just their pitch decks). Former basketball player, current gym enthusiast, forever a hip-hop head. I cook a mean Sunday dinner and my playlists are legendary. Looking for someone ambitious with a great sense of humor.',
      'age', 32,
      'location', 'San Francisco, CA',
      'facts', array['VC partner', 'Ex-college basketball', 'Home chef', 'Hip-hop curator'],
      'topics', array['Startups & investing', 'Basketball', 'Music', 'Cooking'],
      'interests', array['Basketball', 'Working out', 'Cooking', 'Music', 'Mentoring']
    ),
    now() - interval '4 days'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'David Park',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&h=800&fit=crop&q=80',
    false,
    'male',
    jsonb_build_object(
      'bio', 'Creative director at a design agency, moonlighting as a street photographer. Grew up in LA, fell for SF''s fog and weirdness. My happy place is wandering neighborhoods with my camera, finding the best coffee, and debating which Miyazaki film is the greatest. Looking for someone who notices the little things.',
      'age', 29,
      'location', 'San Francisco, CA',
      'facts', array['Creative director', 'Street photographer', 'Coffee snob', 'Anime fan'],
      'topics', array['Design', 'Photography', 'Film', 'Coffee culture'],
      'interests', array['Photography', 'Design', 'Coffee', 'Anime', 'Urban exploring']
    ),
    now() - interval '5 days'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'Alex Rivera',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&h=800&fit=crop&q=80',
    false,
    'male',
    jsonb_build_object(
      'bio', 'Physical therapist helping athletes get back in the game. Former soccer player, current surfing addict. I believe in balance - intense workouts followed by lazy beach days. My love language is acts of service and making people laugh. Looking for someone active who also knows how to relax.',
      'age', 27,
      'location', 'Santa Cruz, CA',
      'facts', array['Sports PT', 'Surfer', 'Ex-soccer player', 'Beach bum'],
      'topics', array['Sports medicine', 'Surfing', 'Fitness', 'Beach life'],
      'interests', array['Surfing', 'Soccer', 'Beach', 'Fitness', 'Cooking']
    ),
    now() - interval '3 days'
  )
on conflict (id) do update set
  full_name = excluded.full_name,
  avatar_url = excluded.avatar_url,
  gender = excluded.gender,
  persona_context = excluded.persona_context,
  last_drop_at = excluded.last_drop_at;
