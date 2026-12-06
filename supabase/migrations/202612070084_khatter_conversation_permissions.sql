-- Reliable, persistent Khatter conversation creation.
-- Create the conversation and all joined participants atomically through one RPC.
create or replace function public.create_team_conversation(
  p_title text default '',
  p_member_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  conversation_id uuid;
  participants uuid[];
begin
  if actor is null or not public.is_fate_found_admin() then
    raise exception 'You are not authorised to create a Khatter space.';
  end if;

  participants := array(
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as selected(member_id)
    where member_id is not null
  );

  if coalesce(cardinality(participants), 0) = 0 then
    raise exception 'Choose at least one team member.';
  end if;

  if exists (
    select 1
    from unnest(participants) as selected(member_id)
    where not exists (
      select 1
      from public.team_members tm
      where tm.auth_user_id = selected.member_id
        and tm.is_active = true
    )
  ) then
    raise exception 'One or more selected team members do not have active dashboard access.';
  end if;

  insert into public.team_conversations (title, is_group, created_by)
  values (
    coalesce(nullif(trim(p_title), ''), ''),
    cardinality(participants) > 1,
    actor
  )
  returning id into conversation_id;

  insert into public.team_conversation_members
    (conversation_id, user_id, invited_by, joined_at)
  select conversation_id, member_id, actor, now()
  from (
    select actor as member_id
    union
    select unnest(participants)
  ) as all_members;

  return conversation_id;
end;
$$;

revoke all on function public.create_team_conversation(text, uuid[]) from public, anon;
grant execute on function public.create_team_conversation(text, uuid[]) to authenticated;

-- A creator can read their conversation immediately, including the INSERT RETURNING path.
drop policy if exists "Members can view their conversations" on public.team_conversations;
drop policy if exists "Creators and members can view conversations" on public.team_conversations;
create policy "Creators and members can view conversations" on public.team_conversations
for select to authenticated
using (
  created_by = (select auth.uid())
  or public.can_access_team_conversation(id)
);

-- Keep participant visibility scoped to the current member or a conversation they belong to.
drop policy if exists "Members can view conversation participants" on public.team_conversation_members;
drop policy if exists "Participants can view conversation participants" on public.team_conversation_members;
create policy "Participants can view conversation participants" on public.team_conversation_members
for select to authenticated
using (
  user_id = (select auth.uid())
  or invited_by = (select auth.uid())
  or public.can_access_team_conversation(conversation_id)
);
