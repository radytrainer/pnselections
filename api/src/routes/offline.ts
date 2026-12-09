import { Router } from "express";
import { asUser } from "../auth";
import { qs, toMany, toOne } from "./util";
import { APPLICATION_SUBMITTED, HAS_SOCIAL_FORM, INTERVIEW_TODO, PASSED_INTERVIEW } from "./students";

/**
 * Everything Field Mode needs to work without internet, in one request:
 * every (RLS-visible) student of the cycle who still has field work — the
 * interview, the application form or the social form — with their full detail, plus the
 * lookups and interview question bank. The browser stores it in IndexedDB
 * (lib/offline/bundle.ts) under the same URLs the normal endpoints use.
 */
export const offlineRouter = Router();

offlineRouter.get("/bundle", async (req, res) => {
  const bundle = await asUser(req, async (db) => {
    const activeCycle = await db.one<{ id: string }>(
      "select id, year, name, status from selection_cycles where status = 'active' limit 1",
    );
    const cycleId = qs(req, "cycleId") ?? activeCycle?.id ?? null;

    const students = cycleId
      ? await db.rows(
          `select s.*,
             ${toOne("provinces", "p", ["name_en"], "p.id = s.province_id", "provinces")},
             ${toOne("school_partners", "sp", ["school_name"], "sp.id = s.school_id", "school_partners")},
             ${toOne("ngo_partners", "np", ["organization_name"], "np.id = s.referred_by_ngo_id", "ngo_partners")},
             (select row_to_json(er) from exam_results er where er.student_id = s.id) as exam_results,
             (select row_to_json(iv) from interviews iv where iv.student_id = s.id) as interviews,
             ${toMany("social_assessments", "sa", "*", "sa.student_id = s.id", "social_assessments")},
             ${toMany("student_documents", "d", ["doc_type", "file_path", "uploaded_at"], "d.student_id = s.id", "student_documents")},
             (select row_to_json(cd) from committee_decisions cd where cd.student_id = s.id) as committee_decisions,
             student_exam_center_name(s.id) as exam_center_name,
             (select ic.name from interview_centers ic where ic.id = s.interview_center_id) as interview_center_name,
             -- Same shape as GET /students/:id/application, so the link/QR shows offline.
             (select json_build_object(
                 'id', a.id, 'student_id', a.student_id, 'token', a.token, 'link_open', a.link_open, 'expires_at', a.expires_at,
                 'data', a.data, 'submitted_at', a.submitted_at, 'created_at', a.created_at, 'updated_at', a.updated_at,
                 'files', coalesce((select json_agg(json_build_object('id', d.id, 'doc_type', d.doc_type, 'file_path', d.file_path,
                                       'original_name', d.original_name, 'uploaded_at', d.uploaded_at) order by d.uploaded_at)
                                    from student_documents d where d.application_id = a.id), '[]'::json))
               from scholarship_applications a where a.student_id = s.id) as application
           from students s
           where s.deleted_at is null and s.cycle_id = $1
             -- Only students with field work left: to interview, or passed the
             -- interview with the application or the social form still to do.
             and (${INTERVIEW_TODO}
                  or (${PASSED_INTERVIEW} and (not ${HAS_SOCIAL_FORM} or not ${APPLICATION_SUBMITTED})))
           order by s.first_name, s.last_name`,
          [cycleId],
        )
      : [];

    const answers = cycleId
      ? await db.rows<{ interview_id: string; answers: { question_id: string; score: number }[] }>(
          `select ia.interview_id, json_agg(json_build_object('question_id', ia.question_id, 'score', ia.score)) as answers
           from interview_answers ia join interviews iv on iv.id = ia.interview_id
           where iv.cycle_id = $1 group by ia.interview_id`,
          [cycleId],
        )
      : [];

    return {
      generatedAt: new Date().toISOString(),
      cycleId,
      activeCycle,
      cycles: await db.rows("select id, year, name, status from selection_cycles order by year desc"),
      provinces: await db.rows("select id, name_en, name_kh, code from provinces order by name_en"),
      schools: await db.rows("select id, school_name from school_partners where deleted_at is null order by school_name"),
      interviewCategories: await db.rows(
        `select c.*, coalesce((select json_agg(row_to_json(q)) from interview_questions q where q.category_id = c.id), '[]'::json) as interview_questions
         from interview_categories c where c.deleted_at is null order by c.display_order`,
      ),
      // For the interview form offline: the cycle's interview centers.
      interviewCenters: cycleId ? await db.rows("select id, cycle_id, name from interview_centers where cycle_id = $1 order by name", [cycleId]) : [],
      // The cycle's interview pass mark, so offline interviews are graded with the same rule.
      interviewPassRule: cycleId
        ? await db.one(
            `select interview_pass_mode as mode, interview_pass_value::float as value,
                    (select count(*)::int from interview_questions where is_active and deleted_at is null) as "questionCount"
               from selection_cycles where id = $1`,
            [cycleId],
          )
        : null,
      students,
      interviewAnswers: Object.fromEntries(answers.map((a) => [a.interview_id, a.answers])),
    };
  });
  res.json(bundle);
});
