-- Khatter messaging foundations: replies, editing, soft deletion, reactions and read receipts.
-- Existing conversations and messages are retained.

alter table public.team_messages
  add column if not exists reply_to_id uuid references public.team_messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

create index if not exists team_messages_reply_idx
  on public.team_messages(reply_to_id)
  where reply_to_id is not null;

drop policy if exists "Authors can edit their own messages" on public.team_messages;
create policy "Authors can edit their own messages" on public.team_messages
for update to authenticated
using (
  sender_id = (select auth.uid())
  and public.can_access_team_conversation(conversation_id)
)
with check (
  sender_id = (select auth.uid())
  and public.can_access_team_conversation(conversation_id)
);

drop policy if exists "Authors can delete their own messages" on public.team_messages;
create policy "Authors can delete their own messages" on public.team_messages
for delete to authenticated
using (
  sender_id = (select auth.uid())
  and public.can_access_team_conversation(conversation_id)
);

grant update, delete on public.team_messages to authenticated;

create table if not exists public.team_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.team_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('like','heart','laugh','wow','sad')),
  created_at timestamptz not null default now(),
  unique(message_id,user_id,reaction)
);

create index if not exists team_message_reactions_message_idx
  on public.team_message_reactions(message_id,created_at);

alter table public.team_message_reactions enable row level security;

drop policy if exists "Conversation members can view message reactions" on public.team_message_reactions;
create policy "Conversation members can view message reactions" on public.team_message_reactions
for select to authenticated
using (
  exists (
    select 1 from public.team_messages m
    where m.id = message_id
      and public.can_access_team_conversation(m.conversation_id)
  )
);

drop policy if exists "Members can add their own message reactions" on public.team_message_reactions;
create policy "Members can add their own message reactions" on public.team_message_reactions
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.team_messages m
    where m.id = message_id
      and m.deleted_at is null
      and public.can_access_team_conversation(m.conversation_id)
  )
);

drop policy if exists "Members can remove their own message reactions" on public.team_message_reactions;
create policy "Members can remove their own message reactions" on public.team_message_reactions
for delete to authenticated
using (user_id = (select auth.uid()));

grant select, insert, delete on public.team_message_reactions to authenticated;

create table if not exists public.team_message_reads (
  message_id uuid not null references public.team_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(message_id,user_id)
);

create index if not exists team_message_reads_user_idx
  on public.team_message_reads(user_id,read_at desc);

alter table public.team_message_reads enable row level security;

drop policy if exists "Conversation members can view read receipts" on public.team_message_reads;
create policy "Conversation members can view read receipts" on public.team_message_reads
for select to authenticated
using (
  exists (
    select 1 from public.team_messages m
    where m.id = message_id
      and public.can_access_team_conversation(m.conversation_id)
  )
);

drop policy if exists "Members can mark messages as read" on public.team_message_reads;
create policy "Members can mark messages as read" on public.team_message_reads
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.team_messages m
    where m.id = message_id
      and m.sender_id <> (select auth.uid())
      and public.can_access_team_conversation(m.conversation_id)
  )
);

drop policy if exists "Members can update their own read receipts" on public.team_message_reads;
create policy "Members can update their own read receipts" on public.team_message_reads
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update on public.team_message_reads to authenticated;

-- Enable live message updates where the Supabase realtime publication is available.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'team_messages'
     ) then
    alter publication supabase_realtime add table public.team_messages;
  end if;
end
$$;
