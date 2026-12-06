-- Link dashboard team records to their Supabase Auth identities.
alter table public.team_members
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

update public.team_members tm
set auth_user_id = u.id
from auth.users u
where lower(tm.email) = lower(u.email)
  and tm.auth_user_id is distinct from u.id;

create unique index if not exists team_members_auth_user_id_unique
  on public.team_members(auth_user_id)
  where auth_user_id is not null;
