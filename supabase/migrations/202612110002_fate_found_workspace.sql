-- Fate & Found Workspace: persistent business documents and per-user sharing.
create table if not exists public.workspace_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled document' check (length(trim(title)) between 1 and 200),
  folder text not null default 'My documents' check (length(trim(folder)) between 1 and 120),
  content_html text not null default '',
  template_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workspace_documents_owner_updated_idx
  on public.workspace_documents(owner_id, updated_at desc);
create table if not exists public.workspace_document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.workspace_documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  permission text not null default 'view' check (permission in ('view','edit')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(document_id,user_id)
);
create index if not exists workspace_document_shares_user_idx
  on public.workspace_document_shares(user_id,document_id);
alter table public.workspace_documents enable row level security;
alter table public.workspace_document_shares enable row level security;
drop policy if exists "Workspace documents can be viewed by owner or shared users" on public.workspace_documents;
create policy "Workspace documents can be viewed by owner or shared users"
  on public.workspace_documents for select to authenticated
  using (owner_id = auth.uid() or exists (
    select 1 from public.workspace_document_shares s
    where s.document_id = id and s.user_id = auth.uid()
  ));
drop policy if exists "Workspace documents can be created by owner" on public.workspace_documents;
create policy "Workspace documents can be created by owner"
  on public.workspace_documents for insert to authenticated
  with check (owner_id = auth.uid() and public.is_fate_found_admin());
drop policy if exists "Workspace documents can be edited by owner or editors" on public.workspace_documents;
create policy "Workspace documents can be edited by owner or editors"
  on public.workspace_documents for update to authenticated
  using (owner_id = auth.uid() or exists (
    select 1 from public.workspace_document_shares s
    where s.document_id = id and s.user_id = auth.uid() and s.permission = 'edit'
  ))
  with check (owner_id = auth.uid() or exists (
    select 1 from public.workspace_document_shares s
    where s.document_id = id and s.user_id = auth.uid() and s.permission = 'edit'
  ));
drop policy if exists "Workspace documents can be deleted by owner" on public.workspace_documents;
create policy "Workspace documents can be deleted by owner"
  on public.workspace_documents for delete to authenticated using (owner_id = auth.uid());
drop policy if exists "Workspace shares visible to owner or recipient" on public.workspace_document_shares;
create policy "Workspace shares visible to owner or recipient"
  on public.workspace_document_shares for select to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.workspace_documents d
    where d.id = document_id and d.owner_id = auth.uid()
  ));
drop policy if exists "Workspace owners can manage shares" on public.workspace_document_shares;
create policy "Workspace owners can manage shares"
  on public.workspace_document_shares for all to authenticated
  using (exists (
    select 1 from public.workspace_documents d
    where d.id = document_id and d.owner_id = auth.uid()
  ))
  with check (created_by = auth.uid() and exists (
    select 1 from public.workspace_documents d
    where d.id = document_id and d.owner_id = auth.uid()
  ));
revoke all on public.workspace_documents, public.workspace_document_shares from anon;
grant select,insert,update,delete on public.workspace_documents, public.workspace_document_shares to authenticated;
grant all on public.workspace_documents, public.workspace_document_shares to service_role;
