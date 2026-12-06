-- Khatter pending invitations and live typing presence.
-- Members added to an existing conversation must accept before they can read messages.
create table if not exists public.team_conversation_typing (
  conversation_id uuid not null references public.team_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key(conversation_id,user_id)
);
alter table public.team_conversation_typing enable row level security;
drop policy if exists "Conversation members read typing" on public.team_conversation_typing;
create policy "Conversation members read typing"
on public.team_conversation_typing for select to authenticated
using (public.can_access_team_conversation(conversation_id));
drop policy if exists "Members update own typing" on public.team_conversation_typing;
create policy "Members update own typing"
on public.team_conversation_typing for insert to authenticated
with check (user_id=(select auth.uid()) and public.can_access_team_conversation(conversation_id));
drop policy if exists "Members refresh own typing" on public.team_conversation_typing;
create policy "Members refresh own typing"
on public.team_conversation_typing for update to authenticated
using (user_id=(select auth.uid()) and public.can_access_team_conversation(conversation_id))
with check (user_id=(select auth.uid()) and public.can_access_team_conversation(conversation_id));
drop policy if exists "Members clear own typing" on public.team_conversation_typing;
create policy "Members clear own typing"
on public.team_conversation_typing for delete to authenticated
using (user_id=(select auth.uid()));
grant select,insert,update,delete on public.team_conversation_typing to authenticated;

-- Pending invitees can see the conversation title and their own invitation row,
-- but can_access_team_conversation still gates message access until accepted.
drop policy if exists "Creators and members can view conversations" on public.team_conversations;
drop policy if exists "Members can view their conversations" on public.team_conversations;
create policy "Creators members and invitees can view conversations"
on public.team_conversations for select to authenticated
using (
  created_by=(select auth.uid())
  or public.can_access_team_conversation(id)
  or exists (
    select 1 from public.team_conversation_members cm
    where cm.conversation_id=id and cm.user_id=(select auth.uid())
  )
);

-- Additions are now invitations; the invitee accepts by setting joined_at.
create or replace function public.manage_team_conversation(
  p_conversation_id uuid,
  p_action text,
  p_member_ids uuid[] default '{}'::uuid[],
  p_title text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  creator uuid;
  owner_access boolean := false;
  selected uuid[];
begin
  if actor is null or not public.is_fate_found_admin() then
    raise exception 'You are not authorised to manage Khatter conversations.';
  end if;
  select created_by into creator from public.team_conversations where id=p_conversation_id;
  if creator is null then raise exception 'Conversation not found.'; end if;
  select public.is_fate_found_owner() into owner_access;
  if creator<>actor and not owner_access then
    raise exception 'Only the conversation creator or an owner can manage this conversation.';
  end if;

  if p_action='rename' then
    update public.team_conversations set title=coalesce(nullif(trim(p_title),''),'')
    where id=p_conversation_id;
  elsif p_action='add' then
    selected:=array(select distinct member_id from unnest(coalesce(p_member_ids,'{}'::uuid[])) as s(member_id) where member_id is not null);
    if coalesce(cardinality(selected),0)=0 then raise exception 'Choose at least one team member to invite.'; end if;
    if exists(select 1 from unnest(selected) as s(member_id) where not exists(select 1 from public.team_members tm where tm.auth_user_id=s.member_id and tm.is_active=true)) then
      raise exception 'One or more selected team members are not active.';
    end if;
    insert into public.team_conversation_members(conversation_id,user_id,invited_by,joined_at)
    select p_conversation_id,s.member_id,actor,null from unnest(selected) as s(member_id)
    on conflict(conversation_id,user_id) do update set invited_by=excluded.invited_by,joined_at=null;
  elsif p_action='remove' then
    delete from public.team_conversation_members
    where conversation_id=p_conversation_id and user_id=any(coalesce(p_member_ids,'{}'::uuid[])) and user_id<>creator;
  else
    raise exception 'Unsupported conversation management action.';
  end if;
end;
$$;
revoke all on function public.manage_team_conversation(uuid,text,uuid[],text) from public,anon;
grant execute on function public.manage_team_conversation(uuid,text,uuid[],text) to authenticated;

create or replace function public.respond_team_conversation_invitation(
  p_conversation_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null or not public.is_fate_found_admin() then raise exception 'Not authorised.'; end if;
  if p_accept then
    update public.team_conversation_members set joined_at=now()
    where conversation_id=p_conversation_id and user_id=actor and joined_at is null;
    if not found then raise exception 'No pending invitation was found.'; end if;
  else
    delete from public.team_conversation_members
    where conversation_id=p_conversation_id and user_id=actor and joined_at is null;
    if not found then raise exception 'No pending invitation was found.'; end if;
  end if;
end;
$$;
revoke all on function public.respond_team_conversation_invitation(uuid,boolean) from public,anon;
grant execute on function public.respond_team_conversation_invitation(uuid,boolean) to authenticated;

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='team_conversation_typing') then
  alter publication supabase_realtime add table public.team_conversation_typing;
 end if;
end $$;
