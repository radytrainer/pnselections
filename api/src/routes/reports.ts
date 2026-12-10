import { Router } from "express";
import { asUser } from "../auth";
import { forbidden } from "../errors";
import { Params, qs, toOne } from "./util";

/**
 * Dashboard + map aggregates. These return the same raw rows the services
 * used to fetch from PostgREST; the services keep their existing in-browser
 * aggregation so the numbers stay identical.
 */
export const reportsRouter = Router();

reportsRouter.get("/dashboard", async (req, res) => {
  const cycleId = qs(req, "cycleId");
  const result = await asUser(req, async (db) => {
    const params = new Params();
    const cycleFilter = cycleId ? ` and s.cycle_id = ${params.add(cycleId)}` : "";
    const students = await db.rows(
      `select s.id, s.first_name, s.last_name, s.gender, s.status, s.elimination_reason,
         ${toOne("provinces", "p", ["name_en"], "p.id = s.province_id", "provinces")},
         ${toOne("ngo_partners", "np", ["organization_name"], "np.id = s.referred_by_ngo_id", "ngo_partners")}
       from students s where s.deleted_at is null${cycleFilter}`,
      params.values,
    );
    const partnerNgos = await db.value<number>("select count(*) from ngo_partners where deleted_at is null");
    const partnerSchools = await db.value<number>("select count(*) from school_partners where deleted_at is null");
    return { students, partnerNgos: partnerNgos ?? 0, partnerSchools: partnerSchools ?? 0 };
  });
  res.json(result);
});

reportsRouter.get("/dashboard/visitor-stats", async (req, res) => {
  const cycleId = qs(req, "cycleId");
  const params = new Params();
  const cycleFilter = cycleId ? ` where sa.cycle_id = ${params.add(cycleId)}` : "";
  const rows = await asUser(req, (db) =>
    db.rows(
      `select sa.student_id, sa.visitor_name,
         ${toOne("users", "u", ["full_name"], "u.id = sa.visitor_id", "users")},
         ${toOne("students", "s", ["deleted_at"], "s.id = sa.student_id", "students")}
       from social_assessments sa${cycleFilter}`,
      params.values,
    ),
  );
  res.json(rows);
});

/**
 * Motivation Interview, Home Visit and Committee figures for the dashboard:
 * one row per student (every cycle, so generations can be compared) with the
 * latest interview, the latest home visit, the committee decision and the
 * members' votes, plus each member's vote count and the interview attendance the
 * selection team enters on Selection Process (interview_result_stats). The
 * browser builds the figures (features/dashboard/stageStats.ts). RLS applies:
 * a role that can't read interviews or home visits gets those columns empty.
 */
const STAGE_ROLES = ["super_admin", "program_manager", "selection_team"];
reportsRouter.get("/dashboard/stage-results", async (req, res) => {
  if (!STAGE_ROLES.includes(req.user?.role ?? "")) throw forbidden();
  const result = await asUser(req, async (db) => {
    const students = await db.rows(
      `select s.id, s.cycle_id, s.gender, s.status, s.elimination_reason,
              p.name_en as province, ic.name as interview_center,
              i.recommendation as interview, i.interview_date,
              sa.id is not null as visited, sa.visit_date, sa.final_score, sa.manual_failed, sa.category,
              coalesce(nullif(trim(sa.visitor_name), ''), u.full_name, u.email) as visitor,
              np.organization_name as ngo,
              cd.decision, cd.decision_date, cd.poor_level,
              cr.avg_vote, coalesce(cr.votes, 0) as votes
         from students s
         left join provinces p on p.id = s.province_id
         left join ngo_partners np on np.id = s.referred_by_ngo_id
         left join committee_decisions cd on cd.student_id = s.id
         left join lateral (select round(avg(score)::numeric, 2)::float as avg_vote, count(*)::int as votes
                              from committee_ratings where student_id = s.id) cr on true
         left join interview_centers ic on ic.id = s.interview_center_id
         left join lateral (select recommendation, interview_date from interviews
                             where student_id = s.id order by updated_at desc limit 1) i on true
         left join lateral (select id, visit_date, final_score, manual_failed, category, visitor_name, visitor_id
                              from social_assessments where student_id = s.id
                             order by visit_number desc limit 1) sa on true
         left join users u on u.id = sa.visitor_id
        where s.deleted_at is null`,
    );
    const interviewAttendance = await db.rows("select cycle_id, attended, absent from interview_result_stats");
    const committeeMembers = await db.rows(
      `select cr.cycle_id, coalesce(u.full_name, u.email) as name, count(*)::int as votes, round(avg(cr.score)::numeric, 2)::float as avg_vote
         from committee_ratings cr join users u on u.id = cr.rated_by
         join students s on s.id = cr.student_id and s.deleted_at is null
        group by cr.cycle_id, coalesce(u.full_name, u.email)`,
    );
    return { students, interviewAttendance, committeeMembers };
  });
  res.json(result);
});

reportsRouter.get("/map/province-stats", async (req, res) => {
  const cycleId = qs(req, "cycleId");
  const result = await asUser(req, async (db) => {
    const provinces = await db.rows("select id, code, name_en from provinces");
    const params = new Params();
    const cycleFilter = cycleId ? ` and s.cycle_id = ${params.add(cycleId)}` : "";
    const students = await db.rows(
      `select s.id, s.gender, s.province_id, s.referred_by_ngo_id,
         ${toOne("exam_results", "er", ["id"], "er.student_id = s.id", "exam_results")},
         ${toOne("interviews", "iv", ["id"], "iv.student_id = s.id", "interviews")},
         coalesce((select json_agg(json_build_object('id', sa.id)) from social_assessments sa where sa.student_id = s.id), '[]'::json) as social_assessments,
         ${toOne("committee_decisions", "cd", ["decision"], "cd.student_id = s.id", "committee_decisions")}
       from students s where s.deleted_at is null${cycleFilter}`,
      params.values,
    );
    return { provinces, students };
  });
  res.json(result);
});

reportsRouter.get("/map/partners", async (req, res) => {
  const result = await asUser(req, async (db) => {
    const ngos = await db.rows(
      `select n.id, n.organization_name, n.lat, n.lng, ${toOne("provinces", "p", ["code"], "p.id = n.province_id", "provinces")}
       from ngo_partners n where n.deleted_at is null`,
    );
    const schools = await db.rows(
      `select sc.id, sc.school_name, sc.lat, sc.lng, ${toOne("provinces", "p", ["code"], "p.id = sc.province_id", "provinces")}
       from school_partners sc where sc.deleted_at is null`,
    );
    return { ngos, schools };
  });
  res.json(result);
});
