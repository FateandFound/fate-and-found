-- Khatter complete collaboration features: attachments, pins, announcements and mentions.
alter table public.team_conversations
  add column if not exists is_announcement boolean not null default false;

alter table public.team_messages
  add column if not exists pinned_at timestamptz,
  add column if not exists pinned_by uuid references auth.users(id) on delete set null;

create index if not exists team_messages_pinned_idx
  on public.team_messages(conversation_id,pinned_at desc)
  where pinned_at is not null;

create table if not exists public.team_message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.team_messages(id) on delete cascade,
  conversation_id uuid not null references public.team_conversations(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  created_at timestamptz not null default now()
);
create index if not exists team_message_attachments_message_idx
  on public.team_message_attachments(message_id,created_at);

alter table public.team_message_attachments enable row level security;
drop policy if exists "Conversation members view Khatter attachments" on public.team_message_attachments;
create policy "Conversation members view Khatter attachments"
on public.team_message_attachments for select to authenticated
using (public.can_access_team_conversation(conversation_id));
drop policy if exists "Members add own Khatter attachments" on public.team_message_attachments;
create policy "Members add own Khatter attachments"
on public.team_message_attachments for insert to authenticated
with check (
 uploaded_by = (select auth.uid())
 and public.can_access_team_conversation(conversation_id)
 and exists (
   select 1 from public.team_messages m
   where m.id = message_id and m.conversation_id = conversation_id
     and m.sender_id = (select auth.uid())
 )
);
drop policy if exists "Uploader removes own Khatter attachments" on public.team_message_attachments;
create policy "Uploader removes own Khatter attachments"
on public.team_message_attachments for delete to authenticated
using (uploaded_by = (select auth.uid()) and public.can_access_team_conversation(conversation_id));
grant select,insert,delete on public.team_message_attachments to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
 'khatter-attachments','khatter-attachments',false,10485760,
 array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
on conflict (id) do update set
 public=false,
 file_size_limit=10485760,
 allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Khatter members read conversation files" on storage.objects;
create policy "Khatter members read conversation files"
on storage.objects for select to authenticated
using (
 bucket_id='khatter-attachments'
 and public.can_access_team_conversation(((storage.foldername(name))[1])::uuid)
);
drop policy if exists "Khatter members upload own conversation files" on storage.objects;
create policy "Khatter members upload own conversation files"
on storage.objects for insert to authenticated
with check (
 bucket_id='khatter-attachments'
 and (storage.foldername(name))[2]=(select auth.uid())::text
 and public.can_access_team_conversation(((storage.foldername(name))[1])::uuid)
);
drop policy if exists "Khatter members delete own conversation files" on storage.objects;
create policy "Khatter members delete own conversation files"
on storage.objects for delete to authenticated
using (
 bucket_id='khatter-attachments'
 and (storage.foldername(name))[2]=(select auth.uid())::text
 and public.can_access_team_conversation(((storage.foldername(name))[1])::uuid)
);

-- Mention records power in-app notifications and unread mention indicators.
create table if not exists public.team_message_mentions (
 message_id uuid not null references public.team_messages(id) on delete cascade,
 conversation_id uuid not null references public.team_conversations(id) on delete cascade,
 mentioned_user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(message_id,mentioned_user_id)
);
alter table public.team_message_mentions enable row level security;
drop policy if exists "Conversation members view Khatter mentions" on public.team_message_mentions;
create policy "Conversation members view Khatter mentions"
on public.team_message_mentions for select to authenticated
using (
 mentioned_user_id=(select auth.uid())
 or public.can_access_team_conversation(conversation_id)
);
drop policy if exists "Members create Khatter mentions" on public.team_message_mentions;
create policy "Members create Khatter mentions"
on public.team_message_mentions for insert to authenticated
with check (
 exists (
  select 1 from public.team_messages m
  where m.id=message_id and m.conversation_id=conversation_id
    and m.sender_id=(select auth.uid())
 )
 and public.can_access_team_conversation(conversation_id)
 and exists (
  select 1 from public.team_conversation_members cm
  where cm.conversation_id=conversation_id and cm.user_id=mentioned_user_id
 )
);
grant select,insert on public.team_message_mentions to authenticated;

-- Enable realtime for all collaboration records used by Khatter.
do $$
declare t text;
begin
 foreach t in array array['team_message_reactions','team_message_reads','team_message_attachments','team_message_mentions'] loop
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
    execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end $$;
