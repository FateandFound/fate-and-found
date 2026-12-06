-- Khatter group management: rename conversations, add participants and remove participants.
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
  is_owner boolean := false;
  selected uuid[];
begin
  if actor is null or not public.is_fate_found_admin() then
    raise exception 'You are not authorised to manage Khatter conversations.';
  end if;

  select created_by into creator
  from public.team_conversations
  where id = p_conversation_id;

  if creator is null then
    raise exception 'Conversation not found.';
  end if;

  select exists (
    select 1 from public.team_members tm
    where tm.auth_user_id = actor and tm.is_active = true and tm.role = 'owner'
  ) into is_owner;

  if creator <> actor and not is_owner then
    raise exception 'Only the conversation creator or an owner can manage this conversation.';
  end if;

  if p_action = 'rename' then
    update public.team_conversations
    set title = coalesce(nullif(trim(p_title), ''), '')
    where id = p_conversation_id;
  elsif p_action = 'add' then
    selected := array(
      select distinct member_id
      from unnest(coalesce(p_member_ids, '{}'::uuid[])) as selected_ids(member_id)
      where member_id is not null
    );
    if coalesce(cardinality(selected), 0) = 0 then
      raise exception 'Choose at least one team member to add.';
    end if;
    if exists (
      select 1 from unnest(selected) as s(member_id)
      where not exists (
        select 1 from public.team_members tm
        where tm.auth_user_id = s.member_id and tm.is_active = true
      )
    ) then
      raise exception 'One or more selected team members are not active.';
    end if;
    insert into public.team_conversation_members(conversation_id,user_id,invited_by,joined_at)
    select p_conversation_id, s.member_id, actor, now()
    from unnest(selected) as s(member_id)
    on conflict (conversation_id,user_id) do nothing;
  elsif p_action = 'remove' then
    delete from public.team_conversation_members
    where conversation_id = p_conversation_id
      and user_id = any(coalesce(p_member_ids, '{}'::uuid[]))
      and user_id <> creator;
  else
    raise exception 'Unsupported conversation management action.';
  end if;
end;
$$;

revoke all on function public.manage_team_conversation(uuid,text,uuid[],text) from public, anon;
grant execute on function public.manage_team_conversation(uuid,text,uuid[],text) to authenticated;
