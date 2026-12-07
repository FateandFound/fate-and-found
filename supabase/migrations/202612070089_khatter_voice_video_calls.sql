-- Khatter one-to-one voice and video call signalling.
-- WebRTC carries audio/video; these tables coordinate call invitations and SDP/ICE exchange.

create table if not exists public.team_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.team_conversations(id) on delete set null,
  call_type text not null check (call_type in ('voice','video')),
  status text not null default 'ringing'
    check (status in ('ringing','accepted','declined','missed','ended')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  constraint team_calls_distinct_participants check (caller_id <> callee_id)
);

create index if not exists team_calls_caller_created_idx
  on public.team_calls(caller_id, created_at desc);
create index if not exists team_calls_callee_created_idx
  on public.team_calls(callee_id, created_at desc);

alter table public.team_calls enable row level security;

drop policy if exists "Call participants can view calls" on public.team_calls;
create policy "Call participants can view calls"
on public.team_calls for select to authenticated
using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));

drop policy if exists "Active team members can start calls" on public.team_calls;
create policy "Active team members can start calls"
on public.team_calls for insert to authenticated
with check (
  caller_id = (select auth.uid())
  and public.is_fate_found_admin()
  and exists (
    select 1 from public.team_members tm
    where tm.auth_user_id = callee_id
      and tm.is_active = true
  )
);

drop policy if exists "Call participants can update calls" on public.team_calls;
create policy "Call participants can update calls"
on public.team_calls for update to authenticated
using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
with check (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));

revoke all on public.team_calls from anon, authenticated;
grant select, insert, update on public.team_calls to authenticated;

create table if not exists public.team_call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.team_calls(id) on delete cascade,
  from_user_id uuid not null references auth.users(id) on delete cascade,
  to_user_id uuid not null references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer','answer','ice-candidate')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint team_call_signals_distinct_participants check (from_user_id <> to_user_id)
);

create index if not exists team_call_signals_call_created_idx
  on public.team_call_signals(call_id, created_at);

alter table public.team_call_signals enable row level security;

drop policy if exists "Call participants can read signalling" on public.team_call_signals;
create policy "Call participants can read signalling"
on public.team_call_signals for select to authenticated
using (
  exists (
    select 1 from public.team_calls c
    where c.id = call_id
      and (c.caller_id = (select auth.uid()) or c.callee_id = (select auth.uid()))
  )
);

drop policy if exists "Call participants can send signalling" on public.team_call_signals;
create policy "Call participants can send signalling"
on public.team_call_signals for insert to authenticated
with check (
  from_user_id = (select auth.uid())
  and exists (
    select 1 from public.team_calls c
    where c.id = call_id
      and (
        (c.caller_id = (select auth.uid()) and c.callee_id = to_user_id)
        or (c.callee_id = (select auth.uid()) and c.caller_id = to_user_id)
      )
  )
);

revoke all on public.team_call_signals from anon, authenticated;
grant select, insert on public.team_call_signals to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'team_calls'
    ) then
      alter publication supabase_realtime add table public.team_calls;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'team_call_signals'
    ) then
      alter publication supabase_realtime add table public.team_call_signals;
    end if;
  end if;
end $$;
