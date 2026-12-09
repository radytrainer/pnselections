-- Staff can fill a student's scholarship application on their behalf (Field
-- Mode, also offline: the device syncs later). Answers are saved through the
-- existing scholarship_applications RLS (insert/update: super_admin,
-- program_manager, selection_team, interview_team). Files go through these
-- functions because student_documents inserts are limited to the selection
-- team (0012); the same roles as the application form may add the photo and
-- attachments here, with the same rules as the public form (0068): the photo
-- replaces the previous one, at most 5 attachments. No link check: staff may
-- enter answers after the student's link is closed or expired.

create or replace function staff_application_add_file(p_student uuid, p_kind text, p_ext text, p_name text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  v_app uuid;
  v_id uuid;
  v_path text;
begin
  if auth_role() not in ('super_admin', 'program_manager', 'selection_team', 'interview_team') then
    return json_build_object('ok', false, 'reason', 'forbidden');
  end if;
  select id into v_app from scholarship_applications where student_id = p_student for update;
  if v_app is null then return json_build_object('ok', false, 'reason', 'not_found'); end if;
  if p_kind not in ('photo', 'file') or p_ext not in ('png', 'jpg', 'webp', 'pdf') or (p_kind = 'photo' and p_ext = 'pdf') then
    return json_build_object('ok', false, 'reason', 'bad_file');
  end if;
  if p_kind = 'photo' then
    delete from student_documents where application_id = v_app and doc_type = 'photo';
  elsif (select count(*) from student_documents where application_id = v_app and doc_type <> 'photo') >= 5 then
    return json_build_object('ok', false, 'reason', 'too_many_files');
  end if;
  v_path := p_student::text || '/' || gen_random_uuid()::text || '.' || p_ext;
  insert into student_documents (student_id, doc_type, file_path, application_id, original_name)
  values (p_student, case when p_kind = 'photo' then 'photo' else 'other' end, v_path, v_app,
          nullif(left(trim(coalesce(p_name, '')), 200), ''))
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id, 'path', v_path);
end $$;

create or replace function staff_application_remove_file(p_student uuid, p_doc uuid)
returns json language plpgsql volatile security definer set search_path = public as $$
begin
  if auth_role() not in ('super_admin', 'program_manager', 'selection_team', 'interview_team') then
    return json_build_object('ok', false, 'reason', 'forbidden');
  end if;
  delete from student_documents d
   using scholarship_applications a
   where d.id = p_doc and d.application_id = a.id and a.student_id = p_student;
  return json_build_object('ok', true);
end $$;

revoke all on function staff_application_add_file(uuid, text, text, text) from public;
revoke all on function staff_application_remove_file(uuid, uuid) from public;
grant execute on function staff_application_add_file(uuid, text, text, text) to authenticated;
grant execute on function staff_application_remove_file(uuid, uuid) to authenticated;
