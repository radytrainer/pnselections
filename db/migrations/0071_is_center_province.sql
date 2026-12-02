-- Public registration form: each exam center now also carries its province_id,
-- so the form can show only the centers in the province the student picked.
-- Same as 0061 otherwise.
create or replace function public_registration_form(p_token text)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  s information_sessions%rowtype;
begin
  select * into s from information_sessions where reg_token = p_token;
  if not found then return json_build_object('status', 'not_found'); end if;
  if not s.reg_open then return json_build_object('status', 'closed', 'session', json_build_object('name', s.name)); end if;
  if s.reg_expires_at is not null and s.reg_expires_at <= now() then
    return json_build_object('status', 'expired', 'session', json_build_object('name', s.name));
  end if;
  return json_build_object(
    'status', 'open',
    'session', json_build_object(
      'name', s.name, 'venue', s.venue, 'date', s.session_date,
      'province', (select name_en from provinces where id = s.province_id),
      'expires_at', s.reg_expires_at,
      'default_exam_center_id', s.default_exam_center_id),
    'centers', coalesce((
      select json_agg(json_build_object('id', ec.id, 'name', ec.name,
               'province_id', ec.province_id,
               'province', (select name_en from provinces p where p.id = ec.province_id)) order by ec.name)
        from exam_centers ec where ec.cycle_id = s.cycle_id), '[]'::json),
    'provinces', coalesce((
      select json_agg(json_build_object('id', p.id, 'name_en', p.name_en, 'name_kh', p.name_kh) order by p.name_en)
        from provinces p), '[]'::json)
  );
end $$;
