-- Written Exams → Report: the parts of the exam report staff write or choose
-- (title, narratives, photos with captions, extra sections, hidden sections).
-- Every number is calculated live from the cycle's exam data when the report
-- is opened; only what can't be derived is stored here. One row per cycle.
create table exam_reports (
  cycle_id uuid primary key references selection_cycles(id) on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_reports_content_size check (pg_column_size(content) < 400000)
);
create trigger trg_exam_reports_updated before update on exam_reports
  for each row execute function set_updated_at();

-- Same roles as the Written Exams page (lib/rbac enterExamScores).
alter table exam_reports enable row level security;
create policy exam_reports_select on exam_reports for select using (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy exam_reports_insert on exam_reports for insert with check (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy exam_reports_update on exam_reports for update using (
  auth_role() in ('super_admin','program_manager','selection_team'));
grant select, insert, update on exam_reports to authenticated;
create trigger trg_audit_exam_reports after insert or update or delete on exam_reports
  for each row execute function write_audit_log();
