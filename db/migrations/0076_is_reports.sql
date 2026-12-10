-- Information sessions → Report: the parts of the IS report staff write or
-- choose (title, narratives, photos with captions, extra sections). Every
-- number is calculated live from the cycle's sessions and registrations when
-- the report is opened; only what can't be derived is stored here. One row per
-- cycle. Mirrors exam_reports (0074).
create table is_reports (
  cycle_id uuid primary key references selection_cycles(id) on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint is_reports_content_size check (pg_column_size(content) < 400000)
);
create trigger trg_is_reports_updated before update on is_reports
  for each row execute function set_updated_at();

-- Same roles as the information_sessions policies (0061).
alter table is_reports enable row level security;
create policy is_reports_select on is_reports for select using (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy is_reports_insert on is_reports for insert with check (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy is_reports_update on is_reports for update using (
  auth_role() in ('super_admin','program_manager','selection_team'));
grant select, insert, update on is_reports to authenticated;
create trigger trg_audit_is_reports after insert or update or delete on is_reports
  for each row execute function write_audit_log();
