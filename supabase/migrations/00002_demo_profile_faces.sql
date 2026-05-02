-- Run if you already applied 00001 (on conflict skipped seed). Updates demo avatars + primary demo name.

update public.profiles
set
  full_name = 'Nikhil Konduru',
  avatar_url = '/profiles/nikhil-konduru.png',
  persona_context = '{"bio":"Building thoughtful products. Always up for good coffee and a real conversation.","facts":["Based in the Bay","Weekend photographer"],"topics":["startups","design","music"]}'::jsonb
where id = '11111111-1111-4111-8111-111111111101';

update public.profiles
set
  avatar_url = 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=800&h=800&fit=crop&q=80'
where id = '22222222-2222-4222-8222-222222222202';
