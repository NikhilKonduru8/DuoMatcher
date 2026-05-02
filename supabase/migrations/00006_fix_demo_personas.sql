-- Ensure Maya Chen and Sophia Rodriguez exist as switchable demo personas
-- These replace Jordan and Sam as female demo users

-- First, ensure the profiles exist with proper UUIDs
INSERT INTO public.profiles (id, full_name, avatar_url, is_verified, gender, persona_context, last_drop_at, algorithm_weights)
VALUES
  (
    '44444444-4444-4444-8444-444444444404',
    'Maya Chen',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'UX researcher by day, salsa dancer by night. I moved to SF from Seattle and fell in love with the weather and the startup energy.',
      'age', 27,
      'location', 'San Francisco, CA',
      'facts', array['Speaks Mandarin', 'Salsa instructor', 'Travel addict', 'Plant mom'],
      'topics', array['Design thinking', 'Latin dance', 'Asian cuisine', 'Travel stories'],
      'interests', array['Dancing', 'Traveling', 'Photography', 'Cooking', 'Yoga']
    ),
    now() - interval '5 days',
    '{"physical_proximity": 0.5, "shared_interests": 0.5, "career_alignment": 0.5, "lifestyle_vibe": 0.5}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555505',
    'Sophia Rodriguez',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&h=800&fit=crop&q=80',
    false,
    'female',
    jsonb_build_object(
      'bio', 'Environmental lawyer fighting for climate justice. Weekends are for farmers markets and hiking with my dog Bella.',
      'age', 29,
      'location', 'Berkeley, CA',
      'facts', array['Climate activist', 'Dog mom', 'Avid reader', 'Home chef'],
      'topics', array['Climate policy', 'Sustainable living', 'Books', 'Food & wine'],
      'interests', array['Hiking', 'Cooking', 'Reading', 'Volunteering', 'Wine tasting']
    ),
    now() - interval '4 days',
    '{"physical_proximity": 0.5, "shared_interests": 0.5, "career_alignment": 0.5, "lifestyle_vibe": 0.5}'::jsonb
  )
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  avatar_url = EXCLUDED.avatar_url,
  gender = EXCLUDED.gender,
  persona_context = EXCLUDED.persona_context;

-- Make sure Nikhil is set as male
UPDATE public.profiles
SET gender = 'male'
WHERE id = '11111111-1111-4111-8111-111111111101';

-- Ensure all female profiles that Nikhil should see have gender set
UPDATE public.profiles
SET gender = 'female'
WHERE full_name IN ('Aisha Patel', 'Emma Thompson', 'Zara Williams', 'Lily Kim')
  AND (gender IS NULL OR gender != 'female');

-- Ensure all male profiles that women should see have gender set
UPDATE public.profiles
SET gender = 'male'
WHERE full_name IN ('Marcus Johnson', 'David Park', 'Alex Rivera')
  AND (gender IS NULL OR gender != 'male');
