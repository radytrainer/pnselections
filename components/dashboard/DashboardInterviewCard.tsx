"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight, MessagesSquare } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Kpi, MiniBars, PassFailBar, SubTitle } from "@/components/dashboard/StatBits";
import { CompareTable, RateTrend, TimeBars } from "@/components/dashboard/StageBits";
import { useStageResults } from "@/components/dashboard/useStageResults";
import { buildInterviewStats, pct } from "@/features/dashboard/stageStats";
import type { Cycle } from "@/services/lookupService";

/**
 * Motivation Interview figures for the dashboard. Follows the dashboard's
 * cycle ("All cycles" = every generation together); the generation
 * comparison always covers every cycle.
 */
export function DashboardInterviewCard({ cycleId, cycles }: { cycleId: string; cycles: Cycle[] }) {
  const { allowed, data, failed } = useStageResults();
  const st = useMemo(() => (data ? buildInterviewStats(data, cycleId, cycles) : null), [data, cycleId, cycles]);
  if (!allowed) return null;
  const scope = cycleId ? (cycles.find((c) => c.id === cycleId)?.name ?? "this cycle") : "all cycles";

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <MessagesSquare className="size-5 text-muted-foreground" /> Motivation Interview
          </CardTitle>
          <CardDescription>
            Interview results for {scope}. Passed = graded A1 or A2; pending = passed the written exam and waiting for an interview.
          </CardDescription>
        </div>
        <Link href="/students" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Open Students &amp; MI <ChevronRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent className="space-y-8">
        {!st ? (
          failed ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load the interview figures. Check your connection and try again.</p>
          ) : (
            <Skeleton className="h-40 w-full" />
          )
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Kpi label="Interviewed" value={st.interviewed.total} split={st.interviewed} />
              <Kpi label="Passed" value={st.passed.total} tone="good" note={st.passRate !== null ? `${st.passRate}% pass rate` : undefined} split={st.passed} />
              <Kpi label="Failed" value={st.failed.total} tone="bad" note={st.failRate !== null ? `${st.failRate}% fail rate` : undefined} split={st.failed} />
              <Kpi label="Pending" value={st.pending.total} note="Waiting for an interview" split={st.pending} />
              <Kpi
                label="Attendance"
                value={st.attendance ? `${st.attendance.present.toLocaleString()} · ${st.attendance.absent.toLocaleString()}` : "—"}
                note={
                  st.attendance
                    ? `Present · Absent (${pct(st.attendance.present, st.attendance.present + st.attendance.absent)}% present)`
                    : "Enter it on Selection Process"
                }
              />
              <Kpi
                label="Pass rate by gender"
                value={st.interviewed.total ? `${pct(st.passed.female, st.interviewed.female)}% · ${pct(st.passed.male, st.interviewed.male)}%` : "—"}
                note="Girls · Boys"
              />
            </dl>

            {st.findings.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
                {st.findings.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span aria-hidden>•</span>
                    {f}
                  </li>
                ))}
              </ul>
            )}

            {!st.interviewed.total && !st.pending.total ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No interviews recorded for {scope} yet. Figures appear here as soon as interviews are saved.
              </p>
            ) : (
              <>
                <div className="grid gap-8 lg:grid-cols-2">
                  <div className="space-y-4">
                    <SubTitle hint="of those interviewed">Result</SubTitle>
                    <PassFailBar label="All interviewed" passed={st.passed.total} failed={st.failed.total} />
                    <PassFailBar label="Girls" passed={st.passed.female} failed={st.failed.female} />
                    <PassFailBar label="Boys" passed={st.passed.male} failed={st.failed.male} />
                  </div>
                  <div className="space-y-6">
                    <div>
                      <SubTitle hint="interviewed">Gender distribution</SubTitle>
                      <MiniBars
                        rows={[
                          { label: "Female", value: st.interviewed.female, extra: `${pct(st.interviewed.female, st.interviewed.total)}%` },
                          { label: "Male", value: st.interviewed.male, extra: `${pct(st.interviewed.male, st.interviewed.total)}%` },
                        ]}
                        color="var(--viz-2)"
                      />
                    </div>
                    <div>
                      <SubTitle hint="of those who passed">Grade</SubTitle>
                      <MiniBars
                        rows={[
                          { label: "A1", value: st.a1 },
                          { label: "A2", value: st.a2 },
                        ]}
                        color="var(--viz-good)"
                        empty="Nobody passed yet."
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-8 lg:grid-cols-2">
                  <div>
                    <SubTitle hint="interviewed, pass rate">By home province</SubTitle>
                    <MiniBars rows={st.byProvince.filter((r) => r.done).map((r) => ({ label: r.label, value: r.done, extra: `${r.passRate}% pass` }))} limit={8} color="var(--viz-3)" />
                  </div>
                  <div>
                    <SubTitle hint="interviewed, pass rate">By interview center</SubTitle>
                    <MiniBars rows={st.byCenter.filter((r) => r.done).map((r) => ({ label: r.label, value: r.done, extra: `${r.passRate}% pass` }))} limit={8} />
                  </div>
                </div>

                <div>
                  <SubTitle hint="side by side">Comparison between interview centers</SubTitle>
                  <CompareTable rows={st.byCenter} label="Interview center" doneLabel="Interviewed" limit={10} />
                </div>

                <div>
                  <SubTitle hint="by interview date">Daily and monthly interviews</SubTitle>
                  <TimeBars daily={st.daily} monthly={st.monthly} empty="No interview dates recorded yet." />
                </div>
              </>
            )}

            <div className="grid gap-8 lg:grid-cols-2">
              <div>
                <SubTitle hint="every cycle">Candidates by generation</SubTitle>
                <CompareTable rows={st.byGeneration} label="Generation" doneLabel="Interviewed" />
              </div>
              <div>
                <SubTitle hint="pass rate per generation, oldest first">Performance trend</SubTitle>
                <RateTrend rows={st.byGeneration} empty="Trends appear once a generation has interview results." />
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
