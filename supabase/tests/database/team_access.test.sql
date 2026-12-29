begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Four users across two businesses let the tests check both role access and tenant isolation.
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner-one@test.jobtrack'),
  ('10000000-0000-4000-8000-000000000002', 'worker-one@test.jobtrack'),
  ('20000000-0000-4000-8000-000000000001', 'owner-two@test.jobtrack'),
  ('20000000-0000-4000-8000-000000000002', 'worker-two@test.jobtrack');

insert into public.businesses (id, name, currency) values
  ('30000000-0000-4000-8000-000000000001', 'Business One', 'PKR'),
  ('30000000-0000-4000-8000-000000000002', 'Business Two', 'USD');

insert into public.business_memberships (business_id, user_id, email, display_name, role) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner-one@test.jobtrack', 'Owner One', 'owner'),
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'worker-one@test.jobtrack', 'Worker One', 'worker'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'owner-two@test.jobtrack', 'Owner Two', 'owner'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'worker-two@test.jobtrack', 'Worker Two', 'worker');

insert into public.jobs (id, business_id, name, customer_name, created_by) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Assigned Job', 'Customer One', '10000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'Unassigned Job', 'Customer Two', '10000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', 'Other Business Job', 'Customer Three', '20000000-0000-4000-8000-000000000001');

insert into public.job_financials (job_id, business_id, price, cost_limit) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 1000, 600),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 2000, 1200),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', 3000, 1800);

insert into public.job_assignments (business_id, job_id, worker_id, assigned_by) values
  ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001');

insert into public.worker_rates (business_id, worker_id, hourly_cost, updated_by) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 25, '10000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 30, '20000000-0000-4000-8000-000000000001');

insert into public.job_costs (id, business_id, job_id, created_by, category, amount, description, review_status) values
  ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'materials', 100, 'Worker one receipt', 'pending'),
  ('50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'materials', 200, 'Owner purchase', 'approved'),
  ('50000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'materials', 300, 'Worker two receipt', 'pending');

insert into public.time_entries (id, business_id, job_id, worker_id, hours, notes, review_status) values
  ('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 4, 'Worker one hours', 'pending'),
  ('60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 6, 'Worker two hours', 'pending');

-- Business One owner: all company jobs and finance, but never another business.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select count(*)::integer from public.jobs), 2, 'owner sees every job in their business');
select is((select count(*)::integer from public.business_memberships), 2, 'owner sees their team roster');
select is((select count(*)::integer from public.job_financials), 2, 'owner sees job prices and cost limits');
select is((select count(*)::integer from public.jobs where id = '40000000-0000-4000-8000-000000000003'), 0, 'owner cannot see another business jobs');
select lives_ok($$select public.create_job('30000000-0000-4000-8000-000000000001', 'New Job', 'New Customer', 'active', 500, 250, '', null, null, '10000000-0000-4000-8000-000000000001')$$, 'owner can create a job and its financial record');
select is((select count(*)::integer from public.jobs), 3, 'created job is visible to its owner');
select is((select count(*)::integer from public.job_financials), 3, 'created job financials are saved with it');

-- Business One worker: assigned work only, no financials or other people costs.
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.jobs), 1, 'worker sees only assigned jobs');
select is((select count(*)::integer from public.jobs where id = '40000000-0000-4000-8000-000000000001'), 1, 'worker sees the assigned job');
select is((select count(*)::integer from public.jobs where id = '40000000-0000-4000-8000-000000000002'), 0, 'worker cannot see unassigned jobs');
select is((select count(*)::integer from public.job_financials), 0, 'worker cannot see job prices or cost limits');
select is((select count(*)::integer from public.worker_rates), 0, 'worker cannot see private hourly rates');
select is((select count(*)::integer from public.job_costs), 1, 'worker sees only their own cost submissions');
select is((select count(*)::integer from public.time_entries), 1, 'worker sees only their own time entries');
select lives_ok($$insert into public.job_costs (business_id, job_id, created_by, category, amount, description) values ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'equipment', 45, 'Allowed assigned-job cost')$$, 'worker can submit a cost on an assigned job');
select lives_ok($$insert into public.time_entries (business_id, job_id, worker_id, hours, notes) values ('30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 2, 'Allowed assigned-job hours')$$, 'worker can submit hours on an assigned job');
select throws_ok($$insert into public.job_costs (business_id, job_id, created_by, category, amount, description) values ('30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'equipment', 45, 'Cross-business cost')$$, '42501', null, 'worker cannot submit costs to another business');
select throws_ok($$update public.job_costs set review_status = 'approved' where id = '50000000-0000-4000-8000-000000000001'$$, 'P0001', 'Only a business owner can review submissions', 'worker cannot approve their own cost');
select throws_ok($$select public.create_job('30000000-0000-4000-8000-000000000001', 'Worker Job', 'Customer', 'active', 100, 50, '', null, null, '10000000-0000-4000-8000-000000000002')$$, 'P0001', 'Only a business owner can create jobs', 'worker cannot create a job');

-- Business Two worker and owner cannot cross into Business One.
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*)::integer from public.jobs), 1, 'second worker sees only their assigned job');
select is((select count(*)::integer from public.jobs where id = '40000000-0000-4000-8000-000000000001'), 0, 'second worker cannot see another business job');
select is((select count(*)::integer from public.job_financials), 0, 'second worker cannot see financial records');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.jobs), 1, 'second owner sees only their own business jobs');
select is((select count(*)::integer from public.job_financials), 1, 'second owner can see their own financial records');

reset role;
select * from finish();
rollback;
