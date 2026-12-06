-- Customer marketing newsletter subscriptions and unsubscribe handling.
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(trim(email)) between 3 and 254),
  status text not null default 'active' check (status in ('active','unsubscribed')),
  consent_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  unsubscribe_token uuid not null default gen_random_uuid(),
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists newsletter_subscribers_email_lower_uidx on public.newsletter_subscribers (lower(email));
create index if not exists newsletter_subscribers_status_created_idx on public.newsletter_subscribers(status, created_at desc);
alter table public.newsletter_subscribers enable row level security;
drop policy if exists "Customers can subscribe to Fate and Found updates" on public.newsletter_subscribers;
create policy "Customers can subscribe to Fate and Found updates"
on public.newsletter_subscribers for insert to anon, authenticated
with check (
  status = 'active'
  and consent_at <= now()
  and char_length(trim(email)) between 3 and 254
  and source = 'website'
);
drop policy if exists "Admins can view newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins can view newsletter subscribers"
on public.newsletter_subscribers for select to authenticated
using (public.is_fate_found_admin());
drop policy if exists "Admins can update newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins can update newsletter subscribers"
on public.newsletter_subscribers for update to authenticated
using (public.is_fate_found_admin())
with check (public.is_fate_found_admin());
revoke all on public.newsletter_subscribers from anon, authenticated;
grant insert on public.newsletter_subscribers to anon, authenticated;
grant select, update on public.newsletter_subscribers to authenticated;
grant all on public.newsletter_subscribers to service_role;

create or replace function public.unsubscribe_newsletter(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.newsletter_subscribers
  set status = 'unsubscribed',
      unsubscribed_at = now(),
      updated_at = now()
  where unsubscribe_token = p_token
    and status = 'active';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke all on function public.unsubscribe_newsletter(uuid) from public;
grant execute on function public.unsubscribe_newsletter(uuid) to anon, authenticated;

create table if not exists public.newsletter_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(trim(subject)) between 1 and 160),
  message text not null check (char_length(trim(message)) between 1 and 5000),
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  sent_at timestamptz not null default now(),
  sent_by uuid references auth.users(id) on delete set null
);
alter table public.newsletter_campaigns enable row level security;
drop policy if exists "Admins can view newsletter campaigns" on public.newsletter_campaigns;
create policy "Admins can view newsletter campaigns" on public.newsletter_campaigns for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can create newsletter campaigns" on public.newsletter_campaigns;
create policy "Admins can create newsletter campaigns" on public.newsletter_campaigns for insert to authenticated with check (public.is_fate_found_admin());
revoke all on public.newsletter_campaigns from anon, authenticated;
grant select, insert on public.newsletter_campaigns to authenticated;
grant all on public.newsletter_campaigns to service_role;
