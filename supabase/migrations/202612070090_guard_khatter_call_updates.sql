-- Tighten update permissions for Khatter call records.
revoke update on public.team_calls from authenticated;
grant update (status, answered_at, ended_at) on public.team_calls to authenticated;

create or replace function public.guard_team_call_updates()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  actor uuid := auth.uid();
begin
  if new.caller_id is distinct from old.caller_id
     or new.callee_id is distinct from old.callee_id
     or new.call_type is distinct from old.call_type
     or new.conversation_id is distinct from old.conversation_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Call participants and call details cannot be changed';
  end if;

  if actor = old.callee_id then
    if old.status <> 'ringing' or new.status not in ('accepted', 'declined') then
      if not (old.status = 'accepted' and new.status = 'ended') then
        raise exception 'The recipient can only accept, decline, or end an active call';
      end if;
    end if;
  elsif actor = old.caller_id then
    if new.status not in ('ended', 'missed') then
      raise exception 'The caller can only cancel or end a call';
    end if;
  else
    raise exception 'Only call participants can update a call';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_team_call_updates on public.team_calls;
create trigger guard_team_call_updates
before update on public.team_calls
for each row execute function public.guard_team_call_updates();
