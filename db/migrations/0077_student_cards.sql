-- Finalists → Main List → Student cards.
--
-- student_card_settings: what staff choose for the cards of one cycle's Main
-- List (generation label, the back text, issue/expiry dates, signer, optional
-- signature/stamp image). The label is free text and is not derived from the
-- cycle's name.
--
-- student_cards: the card number given to a student under a label, so the ID
-- on a reprinted card never changes. Numbers are given in first-name order;
-- students added to the Main List later get the next free number.
create table student_card_settings (
  cycle_id uuid primary key references selection_cycles(id) on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_card_settings_content_size check (pg_column_size(content) < 100000)
);
create trigger trg_student_card_settings_updated before update on student_card_settings
  for each row execute function set_updated_at();

create table student_cards (
  student_id uuid not null references students(id) on delete cascade,
  label text not null check (length(label) between 1 and 40),
  seq integer not null check (seq > 0),
  created_at timestamptz not null default now(),
  primary key (student_id, label),
  unique (label, seq)
);

-- Same roles that edit students and upload their photos.
alter table student_card_settings enable row level security;
create policy student_card_settings_select on student_card_settings for select using (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy student_card_settings_insert on student_card_settings for insert with check (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy student_card_settings_update on student_card_settings for update using (
  auth_role() in ('super_admin','program_manager','selection_team'));
grant select, insert, update on student_card_settings to authenticated;
create trigger trg_audit_student_card_settings after insert or update or delete on student_card_settings
  for each row execute function write_audit_log();

alter table student_cards enable row level security;
create policy student_cards_select on student_cards for select using (
  auth_role() in ('super_admin','program_manager','selection_team'));
create policy student_cards_insert on student_cards for insert with check (
  auth_role() in ('super_admin','program_manager','selection_team'));
grant select, insert on student_cards to authenticated;
create trigger trg_audit_student_cards after insert or update or delete on student_cards
  for each row execute function write_audit_log();
