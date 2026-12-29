-- Team data model for JobTrack. Apply to a Supabase project only after review.
create schema if not exists private;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.business_memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null check (role in ('owner', 'worker')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

-- The first team release supports one business per login; a business switcher
-- can replace this constraint if owners need to share one account across companies.
create unique index if not exists business_memberships_one_business_per_user_idx
  on public.business_memberships (user_id);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  notes text not null default '',
  status text not null default 'active' check (status in ('quoted', 'active', 'completed', 'archived')),
  start_date date,
  due_date date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table if not exists public.job_financials (
  job_id uuid primary key,
  business_id uuid not null,
  price numeric(12, 2) not null default 0 check (price >= 0),
  cost_limit numeric(12, 2) not null default 0 check (cost_limit >= 0),
  updated_at timestamptz not null default now(),
  foreign key (job_id, business_id) references public.jobs(id, business_id) on delete cascade
);

create table if not exists public.job_assignments (
  business_id uuid not null,
  job_id uuid not null,
  worker_id uuid not null,
  assigned_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (job_id, worker_id),
  foreign key (job_id, business_id) references public.jobs(id, business_id) on delete cascade,
  foreign key (business_id, worker_id) references public.business_memberships(business_id, user_id) on delete cascade
);

create table if not exists public.worker_rates (
  business_id uuid not null,
  worker_id uuid not null,
  hourly_cost numeric(10, 2) not null check (hourly_cost >= 0),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (business_id, worker_id),
  foreign key (business_id, worker_id) references public.business_memberships(business_id, user_id) on delete cascade
);

create table if not exists public.job_costs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  job_id uuid not null,
  created_by uuid not null references auth.users(id),
  category text not null check (category in ('materials', 'subcontractor', 'equipment', 'travel', 'other')),
  amount numeric(12, 2) not null check (amount > 0),
  description text not null check (char_length(trim(description)) between 1 and 180),
  reference text not null default '',
  occurred_on date not null default current_date,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, business_id) references public.jobs(id, business_id) on delete cascade
);

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  job_id uuid not null,
  worker_id uuid not null references auth.users(id),
  work_date date not null default current_date,
  hours numeric(6, 2) not null check (hours > 0 and hours <= 24),
  notes text not null default '',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, business_id) references public.jobs(id, business_id) on delete cascade,
  foreign key (business_id, worker_id) references public.business_memberships(business_id, user_id) on delete cascade
);

create index if not exists jobs_business_status_idx on public.jobs (business_id, status, due_date);
create index if not exists assignments_worker_job_idx on public.job_assignments (business_id, worker_id, job_id);
create index if not exists job_costs_job_date_idx on public.job_costs (business_id, job_id, occurred_on desc);
create index if not exists job_costs_submitter_idx on public.job_costs (business_id, created_by, review_status);
create index if not exists time_entries_job_date_idx on public.time_entries (business_id, job_id, work_date desc);
create index if not exists time_entries_worker_idx on public.time_entries (business_id, worker_id, review_status);

-- SECURITY DEFINER helpers let policies check membership without recursive RLS.
create or replace function private.business_role(_business_id uuid)
returns text
language sql stable security definer
set search_path = ''
set row_security = off
as $$
  select m.role from public.business_memberships as m
  where m.business_id = _business_id and m.user_id = (select auth.uid())
$$;

create or replace function private.owns_job(_job_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1 from public.jobs as j
    join public.business_memberships as m on m.business_id = j.business_id
    where j.id = _job_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  )
$$;

create or replace function private.worker_has_job(_job_id uuid, _business_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1 from public.job_assignments as a
    join public.jobs as j on j.id = a.job_id and j.business_id = a.business_id
    join public.business_memberships as m on m.business_id = a.business_id and m.user_id = a.worker_id
    where a.job_id = _job_id and a.business_id = _business_id
      and a.worker_id = (select auth.uid()) and m.role = 'worker' and j.status <> 'archived'
  )
$$;

create or replace function private.guard_worker_review_fields()
returns trigger
language plpgsql security definer
set search_path = ''
set row_security = off
as $$
begin
  if tg_table_name = 'job_costs' then
    if (new.business_id, new.job_id, new.created_by) is distinct from (old.business_id, old.job_id, old.created_by) then
      raise exception 'Cost ownership and job cannot be changed';
    end if;
  else
    if (new.business_id, new.job_id, new.worker_id) is distinct from (old.business_id, old.job_id, old.worker_id) then
      raise exception 'Time ownership and job cannot be changed';
    end if;
  end if;
  if private.business_role(old.business_id) <> 'owner'
     and (new.review_status, new.reviewed_by, new.reviewed_at) is distinct from (old.review_status, old.reviewed_by, old.reviewed_at) then
    raise exception 'Only a business owner can review submissions';
  end if;
  return new;
end
$$;

create or replace function private.guard_assignment_worker()
returns trigger
language plpgsql security definer
set search_path = ''
set row_security = off
as $$
begin
  if not exists (
    select 1 from public.business_memberships as m
    where m.business_id = new.business_id and m.user_id = new.worker_id and m.role = 'worker'
  ) then
    raise exception 'Jobs can only be assigned to active workers in this business';
  end if;
  return new;
end
$$;

drop trigger if exists job_costs_guard_review on public.job_costs;
create trigger job_costs_guard_review before update on public.job_costs
for each row execute function private.guard_worker_review_fields();
drop trigger if exists time_entries_guard_review on public.time_entries;
create trigger time_entries_guard_review before update on public.time_entries
for each row execute function private.guard_worker_review_fields();
drop trigger if exists assignments_guard_worker on public.job_assignments;
create trigger assignments_guard_worker before insert or update on public.job_assignments
for each row execute function private.guard_assignment_worker();

alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.jobs enable row level security;
alter table public.job_financials enable row level security;
alter table public.job_assignments enable row level security;
alter table public.worker_rates enable row level security;
alter table public.job_costs enable row level security;
alter table public.time_entries enable row level security;

drop policy if exists business_member_read on public.businesses;
create policy business_member_read on public.businesses for select to authenticated
using (private.business_role(id) is not null);
drop policy if exists business_owner_update on public.businesses;
create policy business_owner_update on public.businesses for update to authenticated
using (private.business_role(id) = 'owner') with check (private.business_role(id) = 'owner');

drop policy if exists membership_read on public.business_memberships;
create policy membership_read on public.business_memberships for select to authenticated
using (user_id = (select auth.uid()) or private.business_role(business_id) = 'owner');

drop policy if exists jobs_read on public.jobs;
create policy jobs_read on public.jobs for select to authenticated
using (private.business_role(business_id) = 'owner' or private.worker_has_job(id, business_id));
drop policy if exists jobs_owner_insert on public.jobs;
create policy jobs_owner_insert on public.jobs for insert to authenticated
with check (private.business_role(business_id) = 'owner' and created_by = (select auth.uid()));
drop policy if exists jobs_owner_update on public.jobs;
create policy jobs_owner_update on public.jobs for update to authenticated
using (private.business_role(business_id) = 'owner') with check (private.business_role(business_id) = 'owner');
drop policy if exists jobs_owner_delete on public.jobs;
create policy jobs_owner_delete on public.jobs for delete to authenticated
using (private.business_role(business_id) = 'owner');

drop policy if exists job_financials_owner_all on public.job_financials;
create policy job_financials_owner_all on public.job_financials for all to authenticated
using (private.business_role(business_id) = 'owner') with check (private.business_role(business_id) = 'owner');

drop policy if exists assignments_read on public.job_assignments;
create policy assignments_read on public.job_assignments for select to authenticated
using (private.business_role(business_id) = 'owner' or worker_id = (select auth.uid()));
drop policy if exists assignments_owner_insert on public.job_assignments;
create policy assignments_owner_insert on public.job_assignments for insert to authenticated
with check (private.business_role(business_id) = 'owner');
drop policy if exists assignments_owner_delete on public.job_assignments;
create policy assignments_owner_delete on public.job_assignments for delete to authenticated
using (private.business_role(business_id) = 'owner');

drop policy if exists worker_rates_owner_all on public.worker_rates;
create policy worker_rates_owner_all on public.worker_rates for all to authenticated
using (private.business_role(business_id) = 'owner') with check (private.business_role(business_id) = 'owner');

drop policy if exists job_costs_read on public.job_costs;
create policy job_costs_read on public.job_costs for select to authenticated
using (private.business_role(business_id) = 'owner' or (created_by = (select auth.uid()) and private.worker_has_job(job_id, business_id)));
drop policy if exists job_costs_insert on public.job_costs;
create policy job_costs_insert on public.job_costs for insert to authenticated
with check (
  created_by = (select auth.uid()) and (
    (private.business_role(business_id) = 'owner' and review_status in ('pending', 'approved'))
    or (review_status = 'pending' and reviewed_by is null and reviewed_at is null and private.worker_has_job(job_id, business_id))
  )
);
drop policy if exists job_costs_update on public.job_costs;
create policy job_costs_update on public.job_costs for update to authenticated
using (private.business_role(business_id) = 'owner' or (created_by = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)))
with check (private.business_role(business_id) = 'owner' or (created_by = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)));
drop policy if exists job_costs_delete on public.job_costs;
create policy job_costs_delete on public.job_costs for delete to authenticated
using (private.business_role(business_id) = 'owner' or (created_by = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)));

drop policy if exists time_entries_read on public.time_entries;
create policy time_entries_read on public.time_entries for select to authenticated
using (private.business_role(business_id) = 'owner' or (worker_id = (select auth.uid()) and private.worker_has_job(job_id, business_id)));
drop policy if exists time_entries_insert on public.time_entries;
create policy time_entries_insert on public.time_entries for insert to authenticated
with check (worker_id = (select auth.uid()) and review_status = 'pending' and reviewed_by is null and reviewed_at is null and private.worker_has_job(job_id, business_id));
drop policy if exists time_entries_update on public.time_entries;
create policy time_entries_update on public.time_entries for update to authenticated
using (private.business_role(business_id) = 'owner' or (worker_id = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)))
with check (private.business_role(business_id) = 'owner' or (worker_id = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)));
drop policy if exists time_entries_delete on public.time_entries;
create policy time_entries_delete on public.time_entries for delete to authenticated
using (private.business_role(business_id) = 'owner' or (worker_id = (select auth.uid()) and review_status = 'pending' and private.worker_has_job(job_id, business_id)));

create or replace function public.create_job(
  _business_id uuid,
  _name text,
  _customer_name text,
  _status text,
  _price numeric,
  _cost_limit numeric,
  _notes text,
  _start_date date,
  _due_date date,
  _created_by uuid
)
returns uuid
language plpgsql security invoker
set search_path = ''
as $$
declare _job_id uuid;
begin
  if private.business_role(_business_id) is distinct from 'owner' then
    raise exception 'Only a business owner can create jobs';
  end if;
  insert into public.jobs (business_id, name, customer_name, status, notes, start_date, due_date, created_by)
  values (_business_id, trim(_name), trim(_customer_name), _status, coalesce(_notes, ''), _start_date, _due_date, _created_by)
  returning id into _job_id;
  insert into public.job_financials (job_id, business_id, price, cost_limit)
  values (_job_id, _business_id, _price, _cost_limit);
  return _job_id;
end
$$;

create or replace function public.update_job(
  _business_id uuid,
  _job_id uuid,
  _name text,
  _customer_name text,
  _status text,
  _price numeric,
  _cost_limit numeric,
  _notes text,
  _start_date date,
  _due_date date
)
returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if private.business_role(_business_id) is distinct from 'owner' then
    raise exception 'Only a business owner can edit jobs';
  end if;
  update public.jobs
  set name = trim(_name), customer_name = trim(_customer_name), status = _status, notes = coalesce(_notes, ''),
      start_date = _start_date, due_date = _due_date, updated_at = now()
  where id = _job_id and business_id = _business_id;
  if not found then raise exception 'Job not found'; end if;
  update public.job_financials
  set price = _price, cost_limit = _cost_limit, updated_at = now()
  where job_id = _job_id and business_id = _business_id;
end
$$;

grant usage on schema private to authenticated;
grant execute on function private.business_role(uuid) to authenticated;
grant execute on function private.owns_job(uuid) to authenticated;
grant execute on function private.worker_has_job(uuid, uuid) to authenticated;
grant execute on function public.create_job(uuid, text, text, text, numeric, numeric, text, date, date, uuid) to authenticated;
grant execute on function public.update_job(uuid, uuid, text, text, text, numeric, numeric, text, date, date) to authenticated;
grant select, update on public.businesses to authenticated;
grant select on public.business_memberships to authenticated;
grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, update, delete on public.job_financials to authenticated;
grant select, insert, delete on public.job_assignments to authenticated;
grant select, insert, update, delete on public.worker_rates to authenticated;
grant select, insert, update, delete on public.job_costs to authenticated;
grant select, insert, update, delete on public.time_entries to authenticated;

-- Creating the first business/membership and inviting team members must be done
-- in trusted server code using a server-only service key, never browser code.
