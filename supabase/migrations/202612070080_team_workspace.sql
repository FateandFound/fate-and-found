-- Team workspace: activity, consent-based location, tasks and messaging.
create table if not exists public.team_location_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  share_location boolean not null default false,
  location_precision text not null default 'none' check (location_precision in ('none','approximate','precise')),
  updated_at timestamptz not null default now(),
  constraint location_consent_consistent check (
    (share_location = false and location_precision = 'none') or
    (share_location = true and location_precision in ('approximate','precise'))
  )
);
alter table public.team_location_preferences enable row level security;
drop policy if exists "Team can view own location preference" on public.team_location_preferences;
create policy "Team can view own location preference" on public.team_location_preferences
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Team can insert own location preference" on public.team_location_preferences;
create policy "Team can insert own location preference" on public.team_location_preferences
for insert to authenticated with check (user_id = (select auth.uid()) and public.is_fate_found_admin());
drop policy if exists "Team can update own location preference" on public.team_location_preferences;
create policy "Team can update own location preference" on public.team_location_preferences
for update to authenticated using (user_id = (select auth.uid()) and public.is_fate_found_admin())
with check (user_id = (select auth.uid()) and public.is_fate_found_admin());
grant select, insert, update on public.team_location_preferences to authenticated;

create table if not exists public.team_activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_email text not null,
  actor_name text not null,
  action text not null,
  details text not null default '',
  location_label text,
  location_precision text not null default 'none' check (location_precision in ('none','approximate','precise')),
  created_at timestamptz not null default now()
);
create index if not exists team_activity_log_created_idx on public.team_activity_log(created_at desc);
create index if not exists team_activity_log_user_idx on public.team_activity_log(user_id, created_at desc);
alter table public.team_activity_log enable row level security;
drop policy if exists "Admins can read team activity" on public.team_activity_log;
create policy "Admins can read team activity" on public.team_activity_log
for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can record own team activity" on public.team_activity_log;
create policy "Admins can record own team activity" on public.team_activity_log
for insert to authenticated with check (public.is_fate_found_admin() and user_id = (select auth.uid()));
grant select, insert on public.team_activity_log to authenticated;

create table if not exists public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  is_shared boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.team_task_members (
  task_id uuid not null references public.team_tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  accepted_at timestamptz,
  primary key(task_id,user_id)
);
alter table public.team_tasks enable row level security;
alter table public.team_task_members enable row level security;
drop policy if exists "Members can read tasks they belong to" on public.team_tasks;
create policy "Members can read tasks they belong to" on public.team_tasks
for select to authenticated using (
  created_by = (select auth.uid()) or exists (
    select 1 from public.team_task_members m where m.task_id = id and m.user_id = (select auth.uid())
  )
);
drop policy if exists "Admins can create own tasks" on public.team_tasks;
create policy "Admins can create own tasks" on public.team_tasks
for insert to authenticated with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Task owners and collaborators can update tasks" on public.team_tasks;
create policy "Task owners and collaborators can update tasks" on public.team_tasks
for update to authenticated using (
  created_by = (select auth.uid()) or exists (
    select 1 from public.team_task_members m where m.task_id = id and m.user_id = (select auth.uid()) and m.accepted_at is not null
  )
) with check (
  created_by = (select auth.uid()) or exists (
    select 1 from public.team_task_members m where m.task_id = id and m.user_id = (select auth.uid()) and m.accepted_at is not null
  )
);
drop policy if exists "Task creators can delete tasks" on public.team_tasks;
create policy "Task creators can delete tasks" on public.team_tasks
for delete to authenticated using (created_by = (select auth.uid()));
drop policy if exists "Participants can view task invitations" on public.team_task_members;
create policy "Participants can view task invitations" on public.team_task_members
for select to authenticated using (user_id = (select auth.uid()) or invited_by = (select auth.uid()) or exists (
  select 1 from public.team_tasks t where t.id = task_id and t.created_by = (select auth.uid())
));
drop policy if exists "Task creators can invite team members" on public.team_task_members;
create policy "Task creators can invite team members" on public.team_task_members
for insert to authenticated with check (
  invited_by = (select auth.uid()) and public.is_fate_found_admin() and exists (
    select 1 from public.team_tasks t where t.id = task_id and t.created_by = (select auth.uid()) and t.is_shared
  )
);
drop policy if exists "Invitees can respond to invitations" on public.team_task_members;
create policy "Invitees can respond to invitations" on public.team_task_members
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.team_tasks to authenticated;
grant select, insert, update on public.team_task_members to authenticated;

create table if not exists public.team_conversations (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  is_group boolean not null default false,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.team_conversation_members (
  conversation_id uuid not null references public.team_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz,
  primary key(conversation_id,user_id)
);
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.team_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists team_messages_conversation_idx on public.team_messages(conversation_id,created_at);
alter table public.team_conversations enable row level security;
alter table public.team_conversation_members enable row level security;
alter table public.team_messages enable row level security;
drop policy if exists "Members can view their conversations" on public.team_conversations;
create policy "Members can view their conversations" on public.team_conversations
for select to authenticated using (exists(select 1 from public.team_conversation_members m where m.conversation_id=id and m.user_id=(select auth.uid()) and m.joined_at is not null));
drop policy if exists "Admins can create conversations" on public.team_conversations;
create policy "Admins can create conversations" on public.team_conversations
for insert to authenticated with check (public.is_fate_found_admin() and created_by=(select auth.uid()));
drop policy if exists "Members can view conversation participants" on public.team_conversation_members;
create policy "Members can view conversation participants" on public.team_conversation_members
for select to authenticated using (user_id=(select auth.uid()) or invited_by=(select auth.uid()) or exists(select 1 from public.team_conversation_members mine where mine.conversation_id=conversation_id and mine.user_id=(select auth.uid()) and mine.joined_at is not null));
drop policy if exists "Conversation creators can invite members" on public.team_conversation_members;
create policy "Conversation creators can invite members" on public.team_conversation_members
for insert to authenticated with check (invited_by=(select auth.uid()) and public.is_fate_found_admin() and exists(select 1 from public.team_conversations c where c.id=conversation_id and c.created_by=(select auth.uid())));
drop policy if exists "Invitees can join conversations" on public.team_conversation_members;
create policy "Invitees can join conversations" on public.team_conversation_members
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "Participants can read messages" on public.team_messages;
create policy "Participants can read messages" on public.team_messages
for select to authenticated using (exists(select 1 from public.team_conversation_members m where m.conversation_id=team_messages.conversation_id and m.user_id=(select auth.uid()) and m.joined_at is not null));
drop policy if exists "Participants can send messages" on public.team_messages;
create policy "Participants can send messages" on public.team_messages
for insert to authenticated with check (sender_id=(select auth.uid()) and exists(select 1 from public.team_conversation_members m where m.conversation_id=team_messages.conversation_id and m.user_id=(select auth.uid()) and m.joined_at is not null));
grant select, insert on public.team_conversations to authenticated;
grant select, insert, update on public.team_conversation_members to authenticated;
grant select, insert on public.team_messages to authenticated;
