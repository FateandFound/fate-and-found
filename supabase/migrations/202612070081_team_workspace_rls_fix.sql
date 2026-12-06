-- Avoid recursive row-level-security policy evaluation for shared tasks and chats.
create or replace function public.can_access_team_task(target_task uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists(select 1 from public.team_tasks t where t.id=target_task and t.created_by=(select auth.uid()))
 or exists(select 1 from public.team_task_members m where m.task_id=target_task and m.user_id=(select auth.uid()) and m.accepted_at is not null);
$$;
create or replace function public.can_access_team_conversation(target_conversation uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists(select 1 from public.team_conversation_members m where m.conversation_id=target_conversation and m.user_id=(select auth.uid()) and m.joined_at is not null);
$$;
revoke all on function public.can_access_team_task(uuid) from public, anon;
grant execute on function public.can_access_team_task(uuid) to authenticated;
revoke all on function public.can_access_team_conversation(uuid) from public, anon;
grant execute on function public.can_access_team_conversation(uuid) to authenticated;

drop policy if exists "Members can read tasks they belong to" on public.team_tasks;
create policy "Members can read tasks they belong to" on public.team_tasks
for select to authenticated using (public.can_access_team_task(id));
drop policy if exists "Task owners and collaborators can update tasks" on public.team_tasks;
create policy "Task owners and collaborators can update tasks" on public.team_tasks
for update to authenticated using (public.can_access_team_task(id))
with check (public.can_access_team_task(id));

drop policy if exists "Members can view their conversations" on public.team_conversations;
create policy "Members can view their conversations" on public.team_conversations
for select to authenticated using (public.can_access_team_conversation(id));
drop policy if exists "Members can view conversation participants" on public.team_conversation_members;
create policy "Members can view conversation participants" on public.team_conversation_members
for select to authenticated using (user_id=(select auth.uid()) or invited_by=(select auth.uid()) or public.can_access_team_conversation(conversation_id));
drop policy if exists "Participants can read messages" on public.team_messages;
create policy "Participants can read messages" on public.team_messages
for select to authenticated using (public.can_access_team_conversation(conversation_id));
drop policy if exists "Participants can send messages" on public.team_messages;
create policy "Participants can send messages" on public.team_messages
for insert to authenticated with check (sender_id=(select auth.uid()) and public.can_access_team_conversation(conversation_id));
