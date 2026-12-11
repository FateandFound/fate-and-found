-- Persistent Daily Operations tasks and opening/closing checklists.
create table if not exists public.daily_operations_tasks (
 id uuid primary key default gen_random_uuid(),
 task_type text not null default 'task' check (task_type in ('task','opening','closing')),
 title text not null check (char_length(trim(title)) between 2 and 180),
 details text check (details is null or char_length(details) <= 2000),
 assigned_to text check (assigned_to is null or char_length(assigned_to) <= 120),
 task_date date not null default (now() at time zone 'Pacific/Auckland')::date,
 status text not null default 'open' check (status in ('open','in_progress','completed')),
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists daily_operations_tasks_date_idx
 on public.daily_operations_tasks(task_date,task_type,status);
alter table public.daily_operations_tasks enable row level security;
drop policy if exists "Admins can manage daily operations tasks" on public.daily_operations_tasks;
create policy "Admins can manage daily operations tasks" on public.daily_operations_tasks
 for all to authenticated
 using (public.is_fate_found_admin())
 with check (public.is_fate_found_admin());
revoke all on public.daily_operations_tasks from anon, authenticated;
grant select, insert, update, delete on public.daily_operations_tasks to authenticated;
grant all on public.daily_operations_tasks to service_role;
