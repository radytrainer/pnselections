/**
 * Turns a cycle's written-exam data into the Exam Report's figures: attendance,
 * pass/fail, which pass rules candidates failed, per-subject statistics,
 * score distributions, gender, center and province results, top scorers.
 * Scores come from features/written-exam/scoring (the same as the Results tab).
 */
import {
  candidateDetails,
  candidateGender,
  evaluate,
  paperMax,
  round,
  ruleGroups,
  ruleMax,

  ruleThreshold,
  subjectMax,
  type CandidateResult,
  type ExamData,
  type ExamPaper,
} from "@/features/written-exam/scoring";
import { DEFAULT_TOP_COUNT, type ExamReportContent, type SectionKey } from "./content";

export type Count = { total: number; female: number; male: number; other: number };
export type Stat = { n: number; mean: number; median: number; min: number; max: number; sd: number };

export type SubjectRow = {
  key: string;
  paper: string;
  /** Subject name, or the paper name for a whole-paper row. */
  name: string;
  isPaperTotal: boolean;
  /** Points available. */
  max: number;
  /** Minimum to pass, in points, when a pass rule targets exactly this subject/paper. */
  threshold: number | null;
  stat: Stat | null;
  /** Candidates below the threshold (null without a threshold). */
  below: number | null;
  byGender: { female: Stat | null; male: Stat | null };
  /** Candidates per 10%-of-max band: [0–10%), [10–20%) … [90–100%]. */
  bands: number[];
};

export type RuleRow = {
  label: string;
  /** What the rule is about, e.g. "English" or "Mathematics or Logic". */
  target: string;
  passed: number;
  failed: number;
  failedOnly: number;
};

export type PlaceRow = {
  name: string;
  province?: string | null;
  /** Candidates who sat (excluded candidates left out). */
  sat: number;
  passed: number;
  /** Total score across all papers, as a % of the maximum. */
  avg: number | null;
  min: number | null;
  max: number | null;
  /** Candidates meeting each pass rule, in the order of `placeRules`. */
  rulePassed: number[];
};

export type TopRow = {
  rank: number;
  name: string;
  examNumber: string;
  province: string | null;
  scores: { paper: string; score: number; max: number }[];
  pct: number;
  passed: boolean;
};

export type ExamReportModel = {
  cycleName: string;
  title: string;
  subtitle: string;
  preparedBy: string;
  generatedOn: string;
  hasResults: boolean;
  hasRules: boolean;
  registered: Count;
  sat: Count;
  absent: number;
  /** Sat some papers but not all (missing papers count as failed). */
  partial: number;
  excluded: number;
  passed: Count;
  failed: Count;
  attendanceRate: number | null;
  passRate: number | null;
  papers: { name: string; questions: number; cancelled: number; max: number; subjects: string[]; sat: number }[];
  rules: RuleRow[];
  /** e.g. "Failed English only": 40, "Failed Math and Logic and English": 12. */
  failureMix: { label: string; value: number }[];
  subjects: SubjectRow[];
  centers: PlaceRow[];
  provinces: PlaceRow[];
  /** All candidates who sat — the Total row of the center and province tables. */
  placeTotal: PlaceRow;
  /** Column names for `PlaceRow.rulePassed`, e.g. "English", "Mathematics or Logic". */
  placeRules: string[];
  /** Points available across all papers. */
  totalMax: number;
  top: TopRow[];
  dates: { first: string; last: string } | null;
  content: ExamReportContent;
  hidden: Set<SectionKey>;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const emptyCount = (): Count => ({ total: 0, female: 0, male: 0, other: 0 });

function count<T>(items: T[], gender: (t: T) => string | null): Count {
  const c = emptyCount();
  for (const it of items) {
    c.total++;
    const g = gender(it);
    if (g === "female") c.female++;
    else if (g === "male") c.male++;
    else c.other++;
  }
  return c;
}

export function stat(values: number[]): Stat | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((s, v) => s + v, 0) / n;
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const sd = Math.sqrt(sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  return { n, mean: round(mean), median: round(median), min: sorted[0], max: sorted[n - 1], sd: round(sd) };
}

function bands(values: number[], max: number): number[] {
  const out = Array.from({ length: 10 }, () => 0);
  if (max <= 0) return out;
  for (const v of values) out[Math.min(9, Math.max(0, Math.floor((v / max) * 10)))]++;
  return out;
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
export const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Sentence-style list: "A", "A and B", "A, B and C". */
function andList(items: string[]) {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function longDate(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** What a rule is about: the subject's name, or the paper's ("Mathematics", "English"). */
function ruleTarget(data: ExamData, i: number) {
  const rule = data.rules[i];
  const paper = data.papers.find((p) => p.id === rule.paper_id);
  const subject = rule.subject_id ? paper?.subjects.find((s) => s.id === rule.subject_id) : null;
  return subject?.name ?? paper?.name ?? "Deleted paper";
}

/** Short name of a pass-rule group, e.g. "English" or "Mathematics or Logical Reasoning". */
function groupTarget(data: ExamData, group: number[]) {
  return group.map((i) => ruleTarget(data, i)).join(" or ");
}

/** "Mathematics ≥ 40% (8.4 / 21 points)" or "English ≥ 20 / 46 points". */
function groupRuleLabel(data: ExamData, group: number[]) {
  return group
    .map((i) => {
      const rule = data.rules[i];
      const max = ruleMax(rule, data.papers);
      const v = Number(rule.min_value);
      const target = ruleTarget(data, i);
      return rule.unit === "percent"
        ? `${target} ≥ ${fmt(v)}% (${fmt(round(ruleThreshold(rule, max)))} / ${fmt(round(max))} points)`
        : `${target} ≥ ${fmt(round(v))} / ${fmt(round(max))} points`;
    })
    .join(" or ");
}

// ---------------------------------------------------------------------------
export function buildExamReportModel(data: ExamData, content: ExamReportContent): ExamReportModel {
  const all = evaluate(data, data.rules);
  const genderOf = (r: CandidateResult) => candidateGender(r.candidate);
  const hasRules = data.rules.length > 0;

  // "Sat" = at least one paper scored (scanned sheet or manual score).
  const sat = all.filter((r) => Object.keys(r.scores).length > 0);
  const counted = sat.filter((r) => !r.candidate.excluded);
  const passed = counted.filter((r) => r.passed);
  const failed = hasRules ? counted.filter((r) => !r.passed) : [];

  // ---- Pass rules: failures per group ("or" alternatives form one group) ----
  const groups = ruleGroups(data.rules);
  const failedGroups = (r: CandidateResult) =>
    groups.map((g, gi) => (g.some((i) => r.outcomes[i] === "pass") ? -1 : gi)).filter((gi) => gi >= 0);
  const rules: RuleRow[] = groups.map((g, gi) => {
    const failing = counted.filter((r) => failedGroups(r).includes(gi));
    return {
      label: groupRuleLabel(data, g),
      target: groupTarget(data, g),
      passed: counted.length - failing.length,
      failed: failing.length,
      failedOnly: failing.filter((r) => failedGroups(r).length === 1).length,
    };
  });
  const mix = new Map<string, number>();
  for (const r of failed) {
    const names = failedGroups(r).map((gi) => groupTarget(data, groups[gi]));
    const label = names.length ? `Failed ${andList(names)}${names.length === 1 && groups.length > 1 ? " only" : ""}` : "Excluded";
    mix.set(label, (mix.get(label) ?? 0) + 1);
  }
  const failureMix = [...mix.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  // ---- Subjects (and paper totals) ----
  const thresholdFor = (paperId: string, subjectId: string | null, max: number) => {
    // Only a rule that stands alone (not an "or" alternative) is a real minimum for this subject.
    const standalone = groups.filter((g) => g.length === 1).map((g) => data.rules[g[0]]);
    const rule = standalone.find((r) => r.paper_id === paperId && (r.subject_id ?? null) === subjectId);
    return rule ? round(ruleThreshold(rule, max)) : null;
  };
  const subjects: SubjectRow[] = [];
  const pushRow = (paper: ExamPaper, name: string, subjectId: string | null, max: number, get: (r: CandidateResult) => number | undefined) => {
    const rows = counted.filter((r) => r.scores[paper.id]);
    const values = rows.map(get).filter((v): v is number => typeof v === "number");
    const threshold = thresholdFor(paper.id, subjectId, max);
    const forGender = (g: string) => stat(rows.filter((r) => genderOf(r) === g).map(get).filter((v): v is number => typeof v === "number"));
    subjects.push({
      key: `${paper.id}:${subjectId ?? "total"}`,
      paper: paper.name,
      name,
      isPaperTotal: subjectId === null && paper.subjects.length > 0,
      max: round(max),
      threshold,
      stat: stat(values),
      below: threshold === null ? null : values.filter((v) => v + 1e-9 < threshold).length,
      byGender: { female: forGender("female"), male: forGender("male") },
      bands: bands(values, max),
    });
  };
  for (const paper of [...data.papers].sort((a, b) => a.sort_order - b.sort_order)) {
    // A paper with a single subject worth the whole paper: one row (the subject and the
    // total would show identical figures).
    const only = paper.subjects.length === 1 ? paper.subjects[0] : null;
    if (only && Math.abs(subjectMax(paper, only) - paperMax(paper)) < 1e-9) {
      pushRow(paper, only.name, null, paperMax(paper), (r) => r.scores[paper.id]?.total);
      subjects[subjects.length - 1].isPaperTotal = false;
      continue;
    }
    for (const sub of [...paper.subjects].sort((a, b) => a.sort_order - b.sort_order)) {
      pushRow(paper, sub.name, sub.id, subjectMax(paper, sub), (r) => r.scores[paper.id]?.subjects[sub.id]?.score);
    }
    pushRow(paper, paper.subjects.length ? `${paper.name} (total)` : paper.name, null, paperMax(paper), (r) => r.scores[paper.id]?.total);
  }

  // ---- Overall % per candidate (sum of paper scores / sum of maximums) ----
  const totalMax = data.papers.reduce((s, p) => s + paperMax(p), 0);
  const overallPct = (r: CandidateResult) => {
    const earned = data.papers.reduce((s, p) => s + (r.scores[p.id]?.total ?? 0), 0);
    return totalMax > 0 ? (earned / totalMax) * 100 : 0;
  };

  // ---- Centers and provinces ----
  const centerById = new Map(data.centers.map((c) => [c.id, c]));
  const provinceOf = (r: CandidateResult) =>
    candidateDetails(r.candidate).province?.trim() ||
    (r.candidate.center_id ? centerById.get(r.candidate.center_id)?.province_name : null) ||
    "Not recorded";
  const place = (name: string, list: CandidateResult[], province?: string | null): PlaceRow => {
    const pts = list.map(overallPct);
    return {
      name,
      province,
      sat: list.length,
      passed: list.filter((r) => r.passed).length,
      avg: pts.length ? round(pts.reduce((a, b) => a + b, 0) / pts.length) : null,
      min: pts.length ? round(Math.min(...pts)) : null,
      max: pts.length ? round(Math.max(...pts)) : null,
      rulePassed: groups.map((_, gi) => list.filter((r) => !failedGroups(r).includes(gi)).length),
    };
  };
  const byKey = (key: (r: CandidateResult) => string) => {
    const m = new Map<string, CandidateResult[]>();
    for (const r of counted) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  const centers = [...byKey((r) => r.candidate.center_id ?? "").entries()]
    .map(([id, list]) => {
      const c = id ? centerById.get(id) : null;
      return place(c?.name ?? "No center assigned", list, c?.province_name ?? null);
    })
    .sort((a, b) => b.sat - a.sat);
  const provinces = [...byKey(provinceOf).entries()].map(([name, list]) => place(name, list)).sort((a, b) => b.sat - a.sat);

  // ---- Top scorers ----
  const topCount = Math.max(0, Math.min(50, content.topCount ?? DEFAULT_TOP_COUNT));
  const top: TopRow[] = [...counted]
    .sort((a, b) => overallPct(b) - overallPct(a))
    .slice(0, topCount)
    .map((r, i) => {
      const d = candidateDetails(r.candidate);
      return {
        rank: i + 1,
        name: `${d.firstName} ${d.lastName}`.trim() || r.candidate.full_name || "—",
        examNumber: r.candidate.exam_number,
        province: provinceOf(r) === "Not recorded" ? null : provinceOf(r),
        scores: data.papers.map((p) => ({ paper: p.name, score: round(r.scores[p.id]?.total ?? 0), max: round(paperMax(p)) })),
        pct: round(overallPct(r)),
        passed: r.passed,
      };
    });

  // ---- Papers ----
  const papers = [...data.papers]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((p) => ({
      name: p.name,
      questions: p.questions.length,
      cancelled: p.questions.filter((q) => q.cancelled).length,
      max: round(paperMax(p)),
      subjects: [...p.subjects].sort((a, b) => a.sort_order - b.sort_order).map((s) => `${s.name} (${round(subjectMax(p, s))})`),
      sat: sat.filter((r) => r.scores[p.id]).length,
    }));

  const sessionDates = data.centers.flatMap((c) => c.sessions.map((s) => s.session_date)).sort();
  const dates = sessionDates.length ? { first: sessionDates[0], last: sessionDates[sessionDates.length - 1] } : null;

  return {
    cycleName: data.cycle.name,
    title: content.title?.trim() || "Entrance Examination Report",
    subtitle: content.subtitle?.trim() || `Written exam results · ${data.cycle.name}`,
    preparedBy: content.preparedBy?.trim() || "Selection Team, Passerelles numériques Cambodia",
    generatedOn: longDate(new Date().toISOString()),
    hasResults: sat.length > 0,
    hasRules,
    registered: count(all, genderOf),
    sat: count(sat, genderOf),
    absent: all.length - sat.length,
    partial: data.papers.length > 1 ? sat.filter((r) => data.papers.some((p) => !r.scores[p.id])).length : 0,
    excluded: sat.length - counted.length,
    passed: count(passed, genderOf),
    failed: count(failed, genderOf),
    attendanceRate: all.length ? pct(sat.length, all.length) : null,
    passRate: hasRules && counted.length ? pct(passed.length, counted.length) : null,
    papers,
    rules,
    failureMix,
    subjects,
    centers,
    provinces,
    placeTotal: place("Total", counted),
    placeRules: groups.map((g) => groupTarget(data, g)),
    totalMax: round(totalMax),
    top,
    dates,
    content,
    hidden: new Set(content.hidden ?? []),
  };
}

export const describeDates = (d: ExamReportModel["dates"]) =>
  !d ? null : d.first === d.last ? longDate(d.first) : `${longDate(d.first)} – ${longDate(d.last)}`;

/** One-paragraph summary generated from the figures (printed before staff's own text). */
export function summarySentence(m: ExamReportModel): string {
  if (!m.hasResults) return "No exam results have been imported for this cycle yet.";
  const parts = [
    `${fmt(m.sat.total)} of ${fmt(m.registered.total)} registered candidates sat the written exam (${m.attendanceRate}% attendance)`,
  ];
  if (m.passRate !== null) parts.push(`${fmt(m.passed.total)} passed (${m.passRate}%) and ${fmt(m.failed.total)} did not meet the pass rules`);
  const when = describeDates(m.dates);
  return `${parts.join("; ")}.${when ? ` The exam was held on ${when}.` : ""}`;
}

// ---------------------------------------------------------------------------
// Plain-language explanations, written from the figures (printed on the
// Contents, Pass rules and Subject performance pages, and in the Word file).
// ---------------------------------------------------------------------------
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
/** Share of candidates below a rule's minimum from which the report suggests checking the paper. */
const CHECK_SHARE = 80;

/** Rows that stand for what candidates were marked on: subjects, and paper totals that carry a minimum. */
function headlineSubjects(m: ExamReportModel) {
  return m.subjects.filter((s) => s.stat && (!s.isPaperTotal || s.threshold !== null));
}

/** The points a reader should take away, for the Contents page (after summarySentence). */
export function keyFindings(m: ExamReportModel): string[] {
  if (!m.hasResults) return [];
  const out: string[] = [];
  const sat = m.passed.total + m.failed.total;
  const worst = [...m.rules].sort((a, b) => b.failed - a.failed)[0];
  if (worst && m.rules.length > 1 && worst.failed > 0) {
    out.push(`${worst.target} was the main reason candidates did not pass: ${fmt(worst.failed)} of ${fmt(sat)} (${pct(worst.failed, sat)}%) scored below its minimum.`);
  } else if (worst && worst.failed > 0) {
    out.push(`${fmt(worst.failed)} of ${fmt(sat)} candidates (${pct(worst.failed, sat)}%) scored below the ${worst.target} minimum.`);
  }
  const rows = headlineSubjects(m).filter((x) => x.max > 0);
  if (rows.length > 1) {
    const ranked = [...rows].sort((a, b) => b.stat!.mean / b.max - a.stat!.mean / a.max);
    const best = ranked[0];
    const low = ranked[ranked.length - 1];
    out.push(
      `Candidates did best in ${best.name} (average ${fmt(best.stat!.mean)} of ${fmt(best.max)}, ${pct(best.stat!.mean, best.max)}%) and least well in ${low.name} (average ${fmt(low.stat!.mean)} of ${fmt(low.max)}, ${pct(low.stat!.mean, low.max)}%).`,
    );
  }
  for (const r of m.rules) {
    if (sat && pct(r.failed, sat) >= CHECK_SHARE) {
      out.push(`Worth checking: ${pct(r.failed, sat)}% of candidates fell below the ${r.target} minimum. Make sure the minimum and the answer key are right for this paper, or note that it was harder than intended.`);
    }
  }
  return out;
}

/** "In short" for the Pass rules page. */
export function ruleFindings(m: ExamReportModel): string[] {
  if (!m.rules.length) return [];
  const sat = m.passed.total + m.failed.total;
  const out = [`${fmt(m.passed.total)} of ${fmt(sat)} candidates (${pct(m.passed.total, sat)}%) met every rule and passed; ${fmt(m.failed.total)} did not.`];
  for (const r of [...m.rules].sort((a, b) => b.failed - a.failed)) {
    out.push(`${r.target}: ${fmt(r.failed)} candidates (${pct(r.failed, sat)}%) were below the minimum and ${fmt(r.passed)} reached it.`);
  }
  if (m.rules.length > 1) {
    for (const r of m.rules) {
      if (r.failedOnly > 0) out.push(`${plural(r.failedOnly, "candidate")} met every other rule and missed only ${r.target}; without that rule they would have passed.`);
    }
    const several = m.failed.total - m.rules.reduce((n, r) => n + r.failedOnly, 0);
    if (several > 0) out.push(`${plural(several, "candidate")} ${m.rules.length === 2 ? "missed both rules" : "missed more than one rule"}.`);
  }
  if (m.partial > 0) out.push(`${plural(m.partial, "candidate")} did not sit every paper; a missed paper counts as below the minimum, so they are included in "Not met".`);
  return out;
}

export const RULES_HOW_TO_READ = [
  "Met: candidates who reached the minimum score for that rule.",
  "Not met: candidates below the minimum. % not met is their share of all candidates who sat.",
  "Failed only this rule: candidates who met every other rule. This rule alone stopped them; it shows how much each rule changes the result.",
  "Passed every rule: the candidates who pass the exam. One missed rule is enough to fail, so a high score in one subject cannot make up for a low score in another.",
];

/** "In short" for the Subject performance page: one sentence per subject. */
export function subjectFindings(m: ExamReportModel): string[] {
  return headlineSubjects(m).map((x) => {
    const st = x.stat!;
    let text = `${x.name}: the average was ${fmt(st.mean)} of ${fmt(x.max)} points (${pct(st.mean, x.max)}%) and half the candidates scored ${fmt(st.median)} or less. Scores ranged from ${fmt(st.min)} to ${fmt(st.max)}.`;
    if (x.threshold !== null && x.below !== null) {
      text += ` ${fmt(x.below)} of ${fmt(st.n)} (${pct(x.below, st.n)}%) were below the minimum of ${fmt(x.threshold)}.`;
      if (st.max < x.threshold) text += " No candidate reached the minimum.";
      else if (pct(x.below, st.n) >= CHECK_SHARE) {
        text += ` The typical candidate (median ${fmt(st.median)}) was well below the minimum`;
        text += st.max - x.threshold <= x.max * 0.15 ? `, and even the highest score (${fmt(st.max)}) was only just above it.` : ".";
      }
    }
    return text;
  });
}

/** Band i as a share of the maximum, e.g. "30–40%". */
export const bandPctLabel = (i: number) => `${i * 10}–${i === 9 ? 100 : (i + 1) * 10}%`;
/** Band i in points, e.g. "18–24 pts" for a 60-point subject. */
export const bandPointsLabel = (s: SubjectRow, i: number) => `${fmt((s.max * i) / 10)}–${fmt((s.max * (i + 1)) / 10)} pts`;
/** Whether band i lies entirely below the minimum (drawn red). */
export const bandBelowMinimum = (s: SubjectRow, i: number) => s.threshold !== null && s.max > 0 && ((i + 1) * s.max) / 10 <= s.threshold + 1e-9;

/** One plain-language sentence under each histogram. */
export function distributionFinding(s: SubjectRow): string {
  const st = s.stat;
  if (!st || !st.n) return "";
  const used = s.bands.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const top = s.bands.indexOf(Math.max(...s.bands));
  const lo = used[0];
  const hi = used[used.length - 1];
  let text = `The largest group, ${fmt(s.bands[top])} of ${fmt(st.n)} candidates (${pct(s.bands[top], st.n)}%), scored ${bandPctLabel(top)} of the maximum (${bandPointsLabel(s, top)}).`;
  if (lo === hi) text += " Every candidate scored in that band.";
  else {
    text += ` Scores spread from the ${bandPctLabel(lo)} band to the ${bandPctLabel(hi)} band`;
    text += hi === 9 ? "." : `; no one reached ${(hi + 1) * 10}% (${fmt((s.max * (hi + 1)) / 10)} pts).`;
  }
  if (s.threshold !== null && s.below !== null) {
    text += ` ${fmt(s.below)} candidates (${pct(s.below, st.n)}%) scored below the minimum of ${fmt(s.threshold)} pts.`;
  }
  return text;
}

export const DISTRIBUTION_LEAD = "How the scores in each subject are spread out: how many candidates scored low, in the middle or high, and how many fell short of the minimum.";

export const DISTRIBUTION_HOW_TO_READ = [
  "Each chart covers one subject. The scores are split into 10 equal bands from 0% to 100% of the maximum points; under each band you see its percentage range and the same range in points.",
  "The number on top of a bar is how many candidates scored in that band. A taller bar means more candidates.",
  "Bars to the right mean higher scores. If most bars are on the right the subject went well; if they sit on the left, most candidates found it hard.",
  "The dashed red line marks the minimum score needed to pass. Red bars are completely below it: every candidate in them failed this subject. A blue bar that the line cuts through holds some candidates below and some above the minimum.",
  "Each band includes its lower end and stops just before its upper end (for example 30–40% means 30% up to, but not including, 40%). Only the last band includes the full score.",
];

/** Explanation under the center and province tables. */
export function placeHowToRead(m: ExamReportModel): string[] {
  return [
    "Candidates: how many sat the exam (excluded candidates left out). Passed and Pass rate: how many met every pass rule.",
    `Average, Lowest and Highest: total score across all papers as a share of the maximum (${fmt(m.totalMax)} points). For example, 50% means ${fmt(m.totalMax / 2)} points.`,
    ...(m.placeRules.length
      ? [`${m.placeRules.map((r) => `“Met ${r}”`).join(", ").replace(/, ([^,]*)$/, " and $1")}: candidates who reached the minimum for that rule, with the share of candidates underneath. A candidate must meet every rule to pass.`]
      : []),
  ];
}

export const SUBJECTS_HOW_TO_READ = [
  "Max: the points available. Minimum: the score needed to pass (shown when a pass rule applies).",
  "Average: the mean score, with its share of the maximum underneath. Median: the middle score, half the candidates scored this or less.",
  "Lowest and Highest: the weakest and the best score.",
  "Std dev (standard deviation): how spread out the scores are. Small means most candidates scored close to the average; large means scores varied a lot.",
  "Below minimum: candidates under the minimum. Only candidates who sat the paper are counted here, so it can be slightly lower than “Not met” on the Pass rules page.",
];

/** Lines of a "one per line" text, without blanks. */
export const lines = (text?: string) => (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** Paragraphs separated by blank lines (single newlines kept inside a paragraph). */
export const paragraphs = (text?: string) => (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);


/** A report section in print order. Custom sections carry their id. */
export type ReportSection = { key: string; title: string; customId?: string };

/** Which sections print, in order (shared by the printable page and the Word file so numbering matches). */
export function reportSections(m: ExamReportModel): ReportSection[] {
  const show = (k: SectionKey) => !m.hidden.has(k);
  const t = (k: "recommendations" | "conclusion") => m.content.texts?.[k]?.trim() ?? "";
  const out: (ReportSection | null)[] = [
    { key: "intro", title: "Introduction" },
    show("glance") ? { key: "glance", title: "The exam at a glance" } : null,
    show("rules") && m.hasRules ? { key: "rules", title: "Pass rules and failures" } : null,
    show("subjects") ? { key: "subjects", title: "Subject performance" } : null,
    show("distribution") ? { key: "distribution", title: "Score distribution" } : null,
    show("gender") ? { key: "gender", title: "Results by gender" } : null,
    show("centers") ? { key: "centers", title: "Results by exam center" } : null,
    show("provinces") ? { key: "provinces", title: "Results by province" } : null,
    show("top") && m.top.length ? { key: "top", title: "Top scorers" } : null,
    ...(m.content.custom ?? [])
      .filter((c) => c.title.trim() || c.text.trim() || c.photos?.length)
      .map((c) => ({ key: `custom-${c.id}`, title: c.title.trim() || "Untitled section", customId: c.id })),
    lines(t("recommendations")).length ? { key: "recommendations", title: "Recommendations" } : null,
    t("conclusion") || m.content.photos?.conclusion?.length ? { key: "conclusion", title: "Conclusion" } : null,
  ];
  return out.filter((s): s is ReportSection => s !== null);
}

export const sectionNumber = (i: number) => String(i + 1).padStart(2, "0");
