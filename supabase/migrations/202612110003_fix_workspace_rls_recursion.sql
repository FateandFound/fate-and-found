-- Fix recursive RLS evaluation between workspace_documents and workspace_document_shares.
-- SECURITY DEFINER helpers read the underlying tables without re-entering their RLS policies.

create or replace function public.workspace_document_is_owned_by(
  p_document_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_documents d
    where d.id = p_document_id
      and d.owner_id = p_user_id
  );
$$;

create or replace function public.workspace_document_is_shared_with(
  p_document_id uuid,
  p_user_id uuid,
  p_permission text default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_document_shares s
    where s.document_id = p_document_id
      and s.user_id = p_user_id
      and (p_permission is null or s.permission = p_permission)
  );
$$;

revoke all on function public.workspace_document_is_owned_by(uuid, uuid) from public, anon;
revoke all on function public.workspace_document_is_shared_with(uuid, uuid, text) from public, anon;
grant execute on function public.workspace_document_is_owned_by(uuid, uuid) to authenticated, service_role;
grant execute on function public.workspace_document_is_shared_with(uuid, uuid, text) to authenticated, service_role;

drop policy if exists "Workspace documents can be viewed by owner or shared users" on public.workspace_documents;
create policy "Workspace documents can be viewed by owner or shared users"
  on public.workspace_documents for select to authenticated
  using (
    owner_id = auth.uid()
    or public.workspace_document_is_shared_with(id, auth.uid(), null)
  );

drop policy if exists "Workspace documents can be edited by owner or editors" on public.workspace_documents;
create policy "Workspace documents can be edited by owner or editors"
  on public.workspace_documents for update to authenticated
  using (
    owner_id = auth.uid()
    or public.workspace_document_is_shared_with(id, auth.uid(), 'edit')
  )
  with check (
    owner_id = auth.uid()
    or public.workspace_document_is_shared_with(id, auth.uid(), 'edit')
  );

drop policy if exists "Workspace shares visible to owner or recipient" on public.workspace_document_shares;
create policy "Workspace shares visible to owner or recipient"
  on public.workspace_document_shares for select to authenticated
  using (
    user_id = auth.uid()
    or created_by = auth.uid()
    or public.workspace_document_is_owned_by(document_id, auth.uid())
  );

drop policy if exists "Workspace owners can manage shares" on public.workspace_document_shares;
create policy "Workspace owners can manage shares"
  on public.workspace_document_shares for all to authenticated
  using (
    public.workspace_document_is_owned_by(document_id, auth.uid())
  )
  with check (
    created_by = auth.uid()
    and public.workspace_document_is_owned_by(document_id, auth.uid())
  );
