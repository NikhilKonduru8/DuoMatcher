-- Demo: allow reading profile_nudges for any target so switchable personas (Aisha, Emma, etc.)
-- can see AI Shadow knowledge-gap prompts. Previous policy only listed legacy demo UUIDs.

drop policy if exists "nudges_select_own" on public.profile_nudges;
drop policy if exists "nudges_select_demo" on public.profile_nudges;

create policy "nudges_select_demo"
  on public.profile_nudges for select
  using (true);
