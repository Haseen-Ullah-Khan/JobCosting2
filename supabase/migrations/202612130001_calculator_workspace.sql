-- Extend JobTrack's account-backed calculator. This migration preserves every
-- existing job and cost; it only permits the calculator's labor cost category
-- and adds an atomic create-job-with-costs function.

alter table public.job_costs
  drop constraint if exists job_costs_category_check;

alter table public.job_costs
  add constraint job_costs_category_check
  check (category in ('labor', 'materials', 'subcontractor', 'equipment', 'travel', 'other'));

create or replace function public.create_job_with_costs(
  _business_id uuid,
  _name text,
  _customer_name text,
  _status text,
  _price numeric,
  _cost_limit numeric,
  _notes text,
  _start_date date,
  _due_date date,
  _costs jsonb
)
returns uuid
language plpgsql security invoker
set search_path = ''
as $$
declare
  _job_id uuid;
  _cost jsonb;
  _amount numeric;
  _category text;
  _description text;
begin
  if jsonb_typeof(_costs) is distinct from 'array' or jsonb_array_length(_costs) not between 0 and 30 then
    raise exception 'A job can include up to 30 cost entries';
  end if;

  _job_id := public.create_job(
    _business_id, _name, _customer_name, _status, _price, _cost_limit,
    _notes, _start_date, _due_date, auth.uid()
  );

  for _cost in select value from jsonb_array_elements(_costs)
  loop
    _category := _cost ->> 'category';
    _description := trim(coalesce(_cost ->> 'description', ''));
    _amount := (_cost ->> 'amount')::numeric;

    if _category not in ('labor', 'materials', 'subcontractor', 'equipment', 'travel', 'other')
      or _description = '' or char_length(_description) > 180 or _amount <= 0 then
      raise exception 'A cost entry is invalid';
    end if;

    insert into public.job_costs (
      business_id, job_id, created_by, category, amount, description,
      reference, occurred_on, review_status, reviewed_by, reviewed_at
    ) values (
      _business_id, _job_id, auth.uid(), _category, _amount, _description,
      left(coalesce(_cost ->> 'reference', ''), 120),
      coalesce(nullif(_cost ->> 'date', '')::date, current_date),
      'approved', auth.uid(), now()
    );
  end loop;

  return _job_id;
end;
$$;

grant execute on function public.create_job_with_costs(uuid, text, text, text, numeric, numeric, text, date, date, jsonb) to authenticated;
