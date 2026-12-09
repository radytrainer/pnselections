"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileBarChart, FileCheck2 } from "lucide-react";
import { CycleSelect } from "@/components/forms/CycleSelect";
import type { Cycle } from "@/services/lookupService";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Kpi, MiniBars, PassFailBar, SubTitle } from "@/components/dashboard/StatBits";
import { TopicResults } from "@/components/exams/TopicResults";
import { useRole } from "@/hooks/useRole";
import { can } from "@/lib/rbac";
import { buildExamReportModel, fmt, keyFindings, pct, type ExamReportModel } from "@/features/exam-report/model";
import type { ExamData } from "@/features/written-exam/scoring";
import { getExamData } from "@/services/writtenExamService";

/**
 * Written-exam figures for the dashboard (one cycle). Built with the same
 * model as the Exam Report (features/exam-report/model.ts), so the numbers
 * match the printed report. Only for the roles that work on exams, and only
 * once a cycle has imported sheets.
 */
export function DashboardExamCard({ cycleId: dashboardCycleId, cycles }: { cycleId: string; cycles: Cycle[] }) {
  const { role } = useRole();
  const allowed = can(role, "enterExamScores");
  const [data, setData] = useState<ExamData | null | undefined>(undefined);
  // Follows the dashboard's cycle; with "All cycles" it starts on the newest one. Can be changed here.
  const [picked, setPicked] = useState<{ for: string; id: string } | null>(null);
  const cycleId = picked?.for === dashboardCycleId ? picked.id : dashboardCycleId || cycles[0]?.id || "";
  const setCycleId = (id: string) => setPicked({ for: dashboardCycleId, id });
  const cycleName = cycles.find((c) => c.id === cycleId)?.name ?? "this cycle";

  useEffect(() => {
    if (!allowed || !cycleId) return;
    let alive = true;
    setData(undefined);
    getExamData(cycleId)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [allowed, cycleId]);

  const m = useMemo(() => (data ? buildExamReportModel(data, {}) : null), [data]);

  if (!allowed) return null;

  const header = (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
      <div className="space-y-1.5">
        <CardTitle className="flex items-center gap-2">
          <FileCheck2 className="size-5 text-muted-foreground" /> Written exam
        </CardTitle>
        <CardDescription>Scored from the ZipGrade sheets and manual scores with the current answer keys and pass rules.</CardDescription>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
        <CycleSelect cycles={cycles} value={cycleId} onChange={setCycleId} className="w-full sm:w-48" />
        {m?.hasResults && (
          <Link href={`/report/exams/${cycleId}`} target="_blank" className="inline-flex items-center gap-1 text-primary hover:underline">
            <FileBarChart className="size-4" /> Full report
          </Link>
        )}
        <Link href="/exams" className="inline-flex items-center gap-1 text-primary hover:underline">
          Open Written Exams <ChevronRight className="size-4" />
        </Link>
      </div>
    </CardHeader>
  );

  if (!cycleId || data === undefined || !m || !data || !m.hasResults) {
    return (
      <Card>
        {header}
        <CardContent>
          {cycleId && data === undefined ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <div className="space-y-3">
              {m && (
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  <Kpi label="Candidates" value={m.registered.total} split={m.registered} />
                  <Kpi label="Exam papers" value={m.papers.length} note={m.papers.map((p) => p.name).join(", ") || "None set up yet"} />
                  <Kpi label="Pass rules" value={data?.rules.length ?? 0} />
                </dl>
              )}
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                {!cycleId
                  ? "No selection cycle yet."
                  : data === null
                    ? "Couldn't load the written exam figures. Check your connection and try again."
                    : `No exam results for ${cycleName} yet. Pass, fail and score figures appear here once the answer sheets are imported in Written Exams. Pick another cycle above to see its results.`}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      {header}
      <ExamFigures m={m} data={data} />
    </Card>
  );
}

/** The figures themselves (exported for previews/tests with a ready model). */
export function ExamFigures({ m, data }: { m: ExamReportModel; data: ExamData }) {
  const counted = m.passed.total + m.failed.total;
  const passRateOf = (g: "female" | "male") => pct(m.passed[g], m.passed[g] + m.failed[g]);
  // Every subject, then its paper's total (shaded) so each paper has an overall average/min/max too.
  const scoreRows = m.subjects.filter((s) => s.stat);
  const findings = keyFindings(m);

  return (
    <CardContent className="space-y-8">
      {/* Headline numbers */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Candidates" value={m.registered.total} split={m.registered} />
        <Kpi label="Sat the exam" value={m.sat.total} note={m.attendanceRate !== null ? `${m.attendanceRate}% attendance` : undefined} split={m.sat} />
        <Kpi label="Absent" value={m.absent} note={m.registered.total ? `${pct(m.absent, m.registered.total)}% of candidates` : undefined} />
        <Kpi
          label="Passed"
          value={m.hasRules ? m.passed.total : "—"}
          tone={m.hasRules ? "good" : undefined}
          note={m.hasRules ? `${m.passRate}% of those who sat` : "No pass rules yet"}
          split={m.hasRules ? m.passed : undefined}
        />
        <Kpi
          label="Failed"
          value={m.hasRules ? m.failed.total : "—"}
          tone={m.hasRules ? "bad" : undefined}
          note={m.hasRules && counted ? `${pct(m.failed.total, counted)}% of those who sat` : undefined}
          split={m.hasRules ? m.failed : undefined}
        />
        <Kpi
          label="Pass rate by gender"
          value={m.hasRules ? `${passRateOf("female")}% · ${passRateOf("male")}%` : "—"}
          note={m.hasRules ? "Girls · Boys" : undefined}
        />
      </dl>

      {findings.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
          {findings.map((f) => (
            <li key={f} className="flex gap-2">
              <span aria-hidden>•</span>
              {f}
            </li>
          ))}
        </ul>
      )}

      {/* Pass / fail per subject rule, side by side for comparison */}
      {m.hasRules && m.rules.length > 0 && (
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <SubTitle hint="each subject's minimum, compared">Pass and fail by subject</SubTitle>
            <div className="space-y-4">
              {m.rules.map((r) => (
                <PassFailBar
                  key={r.label}
                  label={r.target}
                  passed={r.passed}
                  failed={r.failed}
                  note={m.rules.length > 1 && r.failedOnly > 0 ? `${fmt(r.failedOnly)} failed only this subject · rule: ${r.label}` : `Rule: ${r.label}`}
                />
              ))}
              <PassFailBar label="Overall (all rules)" passed={m.passed.total} failed={m.failed.total} />
            </div>
          </div>
          <div>
            <SubTitle hint="what the candidates who failed missed">Why candidates failed</SubTitle>
            <MiniBars rows={m.failureMix} total={m.failed.total} empty="Nobody failed." color="var(--viz-critical)" wideLabels />
          </div>
        </div>
      )}

      {/* Score statistics */}
      {scoreRows.length > 0 && (
        <div>
          <SubTitle hint="points, of those who sat">Scores by subject</SubTitle>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Subject</th>
                  <th className="px-3 py-2 text-right font-medium">Average</th>
                  <th className="px-3 py-2 text-right font-medium">Median</th>
                  <th className="px-3 py-2 text-right font-medium">Min</th>
                  <th className="px-3 py-2 text-right font-medium">Max</th>
                  <th className="px-3 py-2 text-right font-medium">Girls avg</th>
                  <th className="px-3 py-2 text-right font-medium">Boys avg</th>
                  <th className="px-3 py-2 text-right font-medium">Below minimum</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {scoreRows.map((s) => (
                  <tr key={s.key} className={s.isPaperTotal ? "bg-muted/30" : undefined}>
                    <td className="px-3 py-2">
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        out of {fmt(s.max)}
                        {s.threshold !== null && ` · minimum ${fmt(s.threshold)}`}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span className="font-semibold">{fmt(s.stat!.mean)}</span>
                      <span className="block text-xs text-muted-foreground">{pct(s.stat!.mean, s.max)}%</span>
                    </td>
                    <td className="px-3 py-2 text-right">{fmt(s.stat!.median)}</td>
                    <td className="px-3 py-2 text-right">{fmt(s.stat!.min)}</td>
                    <td className="px-3 py-2 text-right">{fmt(s.stat!.max)}</td>
                    <td className="px-3 py-2 text-right">{s.byGender.female ? fmt(s.byGender.female.mean) : "—"}</td>
                    <td className="px-3 py-2 text-right">{s.byGender.male ? fmt(s.byGender.male.mean) : "—"}</td>
                    <td className="px-3 py-2 text-right">
                      {s.below === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <>
                          {fmt(s.below)} <span className="text-xs text-muted-foreground">{pct(s.below, s.stat!.n)}%</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Where */}
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <SubTitle hint="candidates who sat, pass rate">By exam center</SubTitle>
          <MiniBars
            rows={m.centers.map((c) => ({ label: c.name, value: c.sat, extra: m.hasRules ? `${pct(c.passed, c.sat)}% pass` : undefined }))}
            limit={8}
          />
        </div>
        <div>
          <SubTitle hint="candidates who sat, pass rate">By home province</SubTitle>
          <MiniBars
            rows={m.provinces.map((p) => ({ label: p.name, value: p.sat, extra: m.hasRules ? `${pct(p.passed, p.sat)}% pass` : undefined }))}
            limit={8}
            color="var(--viz-3)"
          />
        </div>
      </div>

      {/* Weakest topics */}
      <div className="grid gap-6 lg:grid-cols-2">
        {data.papers.map((p) =>
          p.questions.some((q) => q.topic) && data.sheets.some((s) => s.paper_id === p.id) ? (
            <div key={p.id}>
              <SubTitle hint="weakest topics first">{p.name}</SubTitle>
              <TopicResults paper={p} sheets={data.sheets} compact />
            </div>
          ) : null,
        )}
      </div>
    </CardContent>
  );
}

