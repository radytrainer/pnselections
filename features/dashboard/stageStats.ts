/**
 * Motivation Interview and Home Visit figures for the dashboard, built in the
 * browser from one row per student (GET /dashboard/stage-results).
 *
 * Interview result (per student):
 *   pass    — latest interview graded A1 or A2
 *   fail    — graded "not recommended" (or eliminated for the interview)
 *   pending — no interview yet, but waiting for one: passed the written exam
 *             ("exam_completed") or already given an interview center, and
 *             not out of the process
 * Home visit result (per student):
 *   reject  — eliminated by the home visit team (an elimination reason that
 *             isn't the written exam's or the interview's)
 *   fail    — visited, and the visit failed: score at or above the threshold
 *             or flagged as failed by the selection team (isFailedHomeVisit)
 *   pass    — visited, and the visit did not fail
 *   pending — passed the interview and still in the process, not visited yet
 */
import { EXAM_FAIL_REASON_PREFIX, INTERVIEW_FAIL_REASON, hasPassedInterview, isOutOfProcess } from "@/lib/constants";
import { CATEGORY_LABELS, FAILED_HOME_VISIT_THRESHOLD, isFailedHomeVisit, type SocialFormCategory } from "@/features/social-form/scoring";

export type StageStudent = {
  id: string;
  cycle_id: string;
  gender: string | null;
  status: string;
  elimination_reason: string | null;
  province: string | null;
  interview_center: string | null;
  interview: string | null;
  interview_date: string | null;
  visited: boolean;
  visit_date: string | null;
  final_score: number | null;
  manual_failed: boolean | null;
  category: string | null;
  visitor: string | null;
};

export type StageResults = {
  students: StageStudent[];
  /** Entered by the selection team on Selection Process (per cycle). */
  interviewAttendance: { cycle_id: string; attended: number; absent: number }[];
};

export type Outcome = "pass" | "fail" | "reject" | "pending";
export type Split = { total: number; female: number; male: number };

/** One row of a "by province / center / team / generation" comparison. */
export type GroupRow = {
  label: string;
  /** Interviewed / visited (decided: pass + fail + reject). */
  done: number;
  pass: number;
  fail: number;
  reject: number;
  pending: number;
  girls: number;
  boys: number;
  /** Pass rate of those decided, or null when none. */
  passRate: number | null;
};

/** Stacked counts for one day or month. */
export type TimeRow = { key: string; label: string; pass: number; fail: number; reject: number };

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

const NOT_RECORDED = "Not recorded";
/** "1 candidate", "12 candidates". */
const candidates = (n: number) => `${n.toLocaleString()} candidate${n === 1 ? "" : "s"}`;

// ---------------------------------------------------------------------------
// Outcomes
// ---------------------------------------------------------------------------
export function interviewOutcome(s: StageStudent): Outcome | null {
  if (s.interview === "A1" || s.interview === "A2") return "pass";
  if (s.interview === "not_recommended" || (s.status === "eliminated" && s.elimination_reason === INTERVIEW_FAIL_REASON)) return "fail";
  if (isOutOfProcess(s.status, s.elimination_reason)) return null;
  if (s.status === "exam_completed" || (s.status === "registered" && s.interview_center)) return "pending";
  return null;
}

/** Eliminated by the home visit team: any elimination reason that isn't the exam's or the interview's. */
const homeVisitRejected = (s: StageStudent) =>
  !!s.elimination_reason?.trim() && !s.elimination_reason.startsWith(EXAM_FAIL_REASON_PREFIX) && s.elimination_reason !== INTERVIEW_FAIL_REASON;

export function homeVisitOutcome(s: StageStudent): Outcome | null {
  if (homeVisitRejected(s)) return "reject";
  if (s.visited) return isFailedHomeVisit(s.final_score ?? 0, s.manual_failed) ? "fail" : "pass";
  const stillIn = !["rejected", "declined", "dropped_out", "selected", "waitlisted"].includes(s.status);
  if (stillIn && hasPassedInterview(s.status, s.elimination_reason)) return "pending";
  return null;
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------
function splitOf(list: StageStudent[]): Split {
  return { total: list.length, female: list.filter((s) => s.gender === "female").length, male: list.filter((s) => s.gender === "male").length };
}

function groupRows(rows: { s: StageStudent; o: Outcome }[], key: (s: StageStudent) => string | null): GroupRow[] {
  const map = new Map<string, GroupRow>();
  for (const { s, o } of rows) {
    const label = key(s)?.trim() || NOT_RECORDED;
    const g = map.get(label) ?? { label, done: 0, pass: 0, fail: 0, reject: 0, pending: 0, girls: 0, boys: 0, passRate: null };
    g[o]++;
    if (o !== "pending") {
      g.done++;
      if (s.gender === "female") g.girls++;
      else if (s.gender === "male") g.boys++;
    }
    map.set(label, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, passRate: g.done ? pct(g.pass, g.done) : null }))
    .sort((a, b) => (a.label === NOT_RECORDED ? 1 : 0) - (b.label === NOT_RECORDED ? 1 : 0) || b.done - a.done || b.pending - a.pending || a.label.localeCompare(b.label));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Daily (last 31 days that had any) and monthly counts, oldest first. */
function timeRows(rows: { o: Outcome; date: string | null }[]): { daily: TimeRow[]; monthly: TimeRow[] } {
  const day = new Map<string, TimeRow>();
  const month = new Map<string, TimeRow>();
  for (const { o, date } of rows) {
    if (!date || o === "pending") continue;
    const d = date.slice(0, 10);
    const m = d.slice(0, 7);
    const dr = day.get(d) ?? { key: d, label: `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`, pass: 0, fail: 0, reject: 0 };
    const mr = month.get(m) ?? { key: m, label: `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`, pass: 0, fail: 0, reject: 0 };
    dr[o]++;
    mr[o]++;
    day.set(d, dr);
    month.set(m, mr);
  }
  const sorted = (m: Map<string, TimeRow>) => [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
  return { daily: sorted(day).slice(-31), monthly: sorted(month) };
}

type Cycle = { id: string; name: string; year?: number | null };

/** Generations oldest first (by year, then name). */
function byGeneration(all: StageStudent[], cycles: Cycle[], outcome: (s: StageStudent) => Outcome | null): GroupRow[] {
  const order = [...cycles].sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.name.localeCompare(b.name));
  const rows = groupRows(
    all.flatMap((s) => {
      const o = outcome(s);
      return o ? [{ s, o }] : [];
    }),
    (s) => cycles.find((c) => c.id === s.cycle_id)?.name ?? null,
  );
  return order.flatMap((c) => rows.filter((r) => r.label === c.name)).filter((r) => r.done + r.pending > 0);
}

// ---- Motivation Interview -------------------------------------------------
export type InterviewStats = {
  interviewed: Split;
  passed: Split;
  failed: Split;
  pending: Split;
  a1: number;
  a2: number;
  passRate: number | null;
  failRate: number | null;
  /** From Selection Process; null when nobody entered it for the cycle(s). */
  attendance: { present: number; absent: number } | null;
  byProvince: GroupRow[];
  byCenter: GroupRow[];
  byGeneration: GroupRow[];
  daily: TimeRow[];
  monthly: TimeRow[];
  findings: string[];
};

export function buildInterviewStats(data: StageResults, cycleId: string, cycles: Cycle[]): InterviewStats {
  const inCycle = data.students.filter((s) => !cycleId || s.cycle_id === cycleId);
  const rows = inCycle.flatMap((s) => {
    const o = interviewOutcome(s);
    return o ? [{ s, o }] : [];
  });
  const of = (o: Outcome) => rows.filter((r) => r.o === o).map((r) => r.s);
  const passed = of("pass");
  const failed = of("fail");
  const done = [...passed, ...failed];
  const att = data.interviewAttendance.filter((a) => !cycleId || a.cycle_id === cycleId);
  const attendance = att.some((a) => a.attended || a.absent)
    ? { present: att.reduce((n, a) => n + a.attended, 0), absent: att.reduce((n, a) => n + a.absent, 0) }
    : null;
  const byCenter = groupRows(rows, (s) => s.interview_center);
  const gen = byGeneration(data.students, cycles, interviewOutcome);

  const findings: string[] = [];
  if (done.length) {
    const rate = (l: StageStudent[]) => pct(l.filter((s) => interviewOutcome(s) === "pass").length, l.length);
    const girls = done.filter((s) => s.gender === "female");
    const boys = done.filter((s) => s.gender === "male");
    findings.push(`${pct(passed.length, done.length)}% of the ${candidates(done.length)} interviewed passed (A1 or A2).`);
    if (girls.length && boys.length) findings.push(`Girls' pass rate ${rate(girls)}%, boys' ${rate(boys)}%.`);
    const centers = byCenter.filter((c) => c.label !== NOT_RECORDED && c.done >= 5 && c.passRate !== null);
    if (centers.length > 1) {
      const best = centers.reduce((a, b) => (b.passRate! > a.passRate! ? b : a));
      const worst = centers.reduce((a, b) => (b.passRate! < a.passRate! ? b : a));
      if (best !== worst) findings.push(`Highest pass rate: ${best.label} (${best.passRate}%); lowest: ${worst.label} (${worst.passRate}%).`);
    }
    const waiting = of("pending").length;
    if (waiting) findings.push(`${candidates(waiting)} ${waiting === 1 ? "is" : "are"} still waiting for an interview.`);
  }

  return {
    interviewed: splitOf(done),
    passed: splitOf(passed),
    failed: splitOf(failed),
    pending: splitOf(of("pending")),
    a1: passed.filter((s) => s.interview === "A1").length,
    a2: passed.filter((s) => s.interview === "A2").length,
    passRate: done.length ? pct(passed.length, done.length) : null,
    failRate: done.length ? pct(failed.length, done.length) : null,
    attendance,
    byProvince: groupRows(rows, (s) => s.province),
    byCenter,
    byGeneration: gen,
    ...timeRows(rows.map((r) => ({ o: r.o, date: r.s.interview_date }))),
    findings,
  };
}

// ---- Home Visit ------------------------------------------------------------
export type HomeVisitStats = {
  /** Visits recorded (pass + fail, and rejected students who were visited). */
  visits: Split;
  passed: Split;
  failed: Split;
  rejected: Split;
  pending: Split;
  passRate: number | null;
  failRate: number | null;
  rejectRate: number | null;
  /** Visited / (visited + still to visit). */
  completionRate: number | null;
  byProvince: GroupRow[];
  byTeam: GroupRow[];
  byGeneration: GroupRow[];
  daily: TimeRow[];
  monthly: TimeRow[];
  reasons: { label: string; value: number }[];
  /** Poverty category of the visited households, per generation. */
  eligibility: { generation: string; total: number; parts: { label: string; value: number }[] }[];
  findings: string[];
};

export const CATEGORY_ORDER: SocialFormCategory[] = ["very_poor", "poor", "medium", "relatively_well_off"];

export function buildHomeVisitStats(data: StageResults, cycleId: string, cycles: Cycle[]): HomeVisitStats {
  const inCycle = data.students.filter((s) => !cycleId || s.cycle_id === cycleId);
  const rows = inCycle.flatMap((s) => {
    const o = homeVisitOutcome(s);
    return o ? [{ s, o }] : [];
  });
  const of = (o: Outcome) => rows.filter((r) => r.o === o).map((r) => r.s);
  const passed = of("pass");
  const failed = of("fail");
  const rejected = of("reject");
  const pending = of("pending");
  const decided = passed.length + failed.length + rejected.length;
  const visited = inCycle.filter((s) => s.visited);

  const reasons = new Map<string, number>();
  const bump = (k: string) => reasons.set(k, (reasons.get(k) ?? 0) + 1);
  for (const s of failed) bump(s.manual_failed ? "Failed: flagged by the selection team" : `Failed: score ${FAILED_HOME_VISIT_THRESHOLD} or more (household too well-off)`);
  for (const s of rejected) bump(`Rejected: ${s.elimination_reason!.trim()}`);

  const order = [...cycles].sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.name.localeCompare(b.name));
  const eligibility = order
    .map((c) => {
      const v = data.students.filter((s) => s.cycle_id === c.id && s.visited && s.category);
      return {
        generation: c.name,
        total: v.length,
        parts: CATEGORY_ORDER.map((k) => ({ label: CATEGORY_LABELS[k], value: v.filter((s) => s.category === k).length })),
      };
    })
    .filter((g) => g.total > 0);

  const byTeam = groupRows(rows.filter((r) => r.o !== "pending"), (s) => s.visitor);
  const findings: string[] = [];
  if (decided) {
    findings.push(`${pct(passed.length, decided)}% of the ${decided.toLocaleString()} home visit results are a pass.`);
    if (pending.length || visited.length) findings.push(`${pct(visited.length, visited.length + pending.length)}% of the home visits are done; ${candidates(pending.length)} still to visit.`);
    const top = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) findings.push(`Most common reason for not passing: ${top[0].replace(/^(Failed|Rejected): /, "")} (${top[1]}).`);
  }

  return {
    visits: splitOf(visited),
    passed: splitOf(passed),
    failed: splitOf(failed),
    rejected: splitOf(rejected),
    pending: splitOf(pending),
    passRate: decided ? pct(passed.length, decided) : null,
    failRate: decided ? pct(failed.length, decided) : null,
    rejectRate: decided ? pct(rejected.length, decided) : null,
    completionRate: visited.length + pending.length ? pct(visited.length, visited.length + pending.length) : null,
    byProvince: groupRows(rows, (s) => s.province),
    byTeam,
    byGeneration: byGeneration(data.students, cycles, homeVisitOutcome),
    ...timeRows(rows.map((r) => ({ o: r.o, date: r.s.visit_date }))),
    reasons: [...reasons.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    eligibility,
    findings,
  };
}
