create table if not exists public.sales_rep_salary_adjustments (
  id uuid primary key default gen_random_uuid(),
  rep_id uuid not null references public.sales_reps(id) on delete cascade,
  weekly_salary numeric not null,
  effective_date date not null,
  end_date date,
  note text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  constraint salary_adj_valid_dates check (end_date is null or end_date >= effective_date)
);

create index if not exists idx_salary_adj_rep_date
  on public.sales_rep_salary_adjustments (rep_id, effective_date);

alter table public.sales_rep_salary_adjustments enable row level security;

create policy "allow_select_all" on public.sales_rep_salary_adjustments
  for select using (true);

create policy "allow_insert_auth" on public.sales_rep_salary_adjustments
  for insert with check (auth.role() = 'authenticated');

create policy "allow_update_auth" on public.sales_rep_salary_adjustments
  for update using (auth.role() = 'authenticated');

create policy "allow_delete_auth" on public.sales_rep_salary_adjustments
  for delete using (auth.role() = 'authenticated');

