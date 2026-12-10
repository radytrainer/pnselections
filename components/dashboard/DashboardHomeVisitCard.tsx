"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight, House } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Kpi, MiniBars, SubTitle } from "@/components/dashboard/StatBits";
import { CompareTable, RateTrend, ShareBars, TimeBars } from "@/components/dashboard/StageBits";
import { useStageResults } from "@/components/dashboard/useStageResults";
import { buildHomeVisitStats, pct } from "@/features/dashboard/stageStats";
import { FAILED_HOME_VISIT_THRESHOLD } from "@/features/social-form/scoring";
import type { Cycle } from "@/services/lookupService";

/** Passed / failed / rejected on one bar, with counts and shares (never color alone). */
function OutcomeBar({ label, pass, fail, reject }: { label: string; pass: number; fail: number; reject: number }) {
  const total = pass + fail + reject;
  const parts = [
    { name: "Passed", v: pass, color: "var(--viz-good)", cls: "text-emerald-700 dark:text-emerald-400" },
    { name: "Failed", v: fail, color: "var(--viz-critical)", cls: "text-rose-700 dark:text-rose-400" },
    { name: "Rejected", v: reject, color: "var(--viz-warning)", cls: "text-amber-700 dark:text-amber-400" },
  ];
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {parts.map((p, i) => (
            <span key={p.name}>
              {i > 0 && " · "}
              <span className={`font-medium ${p.cls}`}>
                {p.name} {p.v.toLocaleString()}
              </span>{" "}
              ({pct(p.v, total)}%)
            </span>
          ))}
        </span>
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${pass} passed, ${fail} failed, ${reject} rejected`}>
        {parts.map((p) => (
          <div key={p.name} className="h-full" style={{ background: p.color, width: `${total ? (p.v / total) * 100 : 0}%` }} />
        ))}
      </div>
    </div>
  );
}

/**
 * Home Visit figures for the dashboard. Follows the dashboard's cycle ("All
 * cycles" = every generation together); the generation comparison and the
 * eligibility trend always cover every cycle.
 */
export function DashboardHomeVisitCard({ cycleId, cycles }: { cycleId: string; cycles: Cycle[] }) {
  const { allowed, data, failed } = useStageResults();
  const st = useMemo(() => (data ? buildHomeVisitStats(data, cycleId, cycles) : null), [data, cycleId, cycles]);
  if (!allowed) return null;
  const scope = cycleId ? (cycles.find((c) => c.id === cycleId)?.name ?? "this cycle") : "all cycles";

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <House className="size-5 text-muted-foreground" /> Home Visit
          </CardTitle>
          <CardDescription>
            Home visit results for {scope}. Failed = score {FAILED_HOME_VISIT_THRESHOLD}+ or flagged as failed; rejected = eliminated by the home visit team; pending = passed the
            interview, not visited yet.
          </CardDescription>
        </div>
        <Link href="/field" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Open Field Mode <ChevronRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent className="space-y-8">
        {!st ? (
          failed ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load the home visit figures. Check your connection and try again.</p>
          ) : (
            <Skeleton className="h-40 w-full" />
          )
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Kpi label="Home visits" value={st.visits.total} split={st.visits} />
              <Kpi label="Passed" value={st.passed.total} tone="good" note={st.passRate !== null ? `${st.passRate}% pass rate` : undefined} split={st.passed} />
              <Kpi label="Failed" value={st.failed.total} tone="bad" note={st.failRate !== null ? `${st.failRate}% fail rate` : undefined} split={st.failed} />
              <Kpi label="Rejected" value={st.rejected.total} note={st.rejectRate !== null ? `${st.rejectRate}% rejection rate` : undefined} split={st.rejected} />
              <Kpi label="Pending" value={st.pending.total} note="Passed interview, not visited" split={st.pending} />
              <Kpi label="Completion rate" value={st.completionRate !== null ? `${st.completionRate}%` : "—"} note="Visited of those to visit" />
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

            {!st.visits.total && !st.pending.total && !st.rejected.total ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No home visits recorded for {scope} yet. Figures appear here as soon as social forms are saved.
              </p>
            ) : (
              <>
                <div className="grid gap-8 lg:grid-cols-2">
                  <div className="space-y-4">
                    <SubTitle hint="of the results so far">Result</SubTitle>
                    <OutcomeBar label="All candidates" pass={st.passed.total} fail={st.failed.total} reject={st.rejected.total} />
                    <OutcomeBar label="Girls" pass={st.passed.female} fail={st.failed.female} reject={st.rejected.female} />
                    <OutcomeBar label="Boys" pass={st.passed.male} fail={st.failed.male} reject={st.rejected.male} />
                    <div className="pt-2">
                      <SubTitle hint="visited">Gender distribution</SubTitle>
                      <MiniBars
                        rows={[
                          { label: "Female", value: st.visits.female, extra: `${pct(st.visits.female, st.visits.total)}%` },
                          { label: "Male", value: st.visits.male, extra: `${pct(st.visits.male, st.visits.total)}%` },
                        ]}
                        color="var(--viz-2)"
                      />
                    </div>
                  </div>
                  <div>
                    <SubTitle hint="failed and rejected candidates">Reasons for rejection or failure</SubTitle>
                    <MiniBars rows={st.reasons} empty="Nobody failed or was rejected." color="var(--viz-critical)" wideLabels limit={8} />
                  </div>
                </div>

                <div className="grid gap-8 lg:grid-cols-2">
                  <div>
                    <SubTitle hint="results, pass rate">By home province</SubTitle>
                    <MiniBars rows={st.byProvince.filter((r) => r.done).map((r) => ({ label: r.label, value: r.done, extra: `${r.passRate}% pass` }))} limit={8} color="var(--viz-3)" />
                  </div>
                  <div>
                    <SubTitle hint="results, pass rate">By home visit team</SubTitle>
                    <MiniBars rows={st.byTeam.map((r) => ({ label: r.label, value: r.done, extra: `${r.passRate}% pass` }))} limit={8} />
                  </div>
                </div>

                <div>
                  <SubTitle hint="side by side">Comparison between provinces</SubTitle>
                  <CompareTable rows={st.byProvince} label="Province" doneLabel="Results" withReject limit={10} />
                </div>
                <div>
                  <SubTitle hint="who recorded the visit">Comparison between home visit teams</SubTitle>
                  <CompareTable rows={st.byTeam} label="Team / visitor" doneLabel="Results" withReject limit={10} />
                </div>

                <div>
                  <SubTitle hint="by visit date">Daily and monthly home visits</SubTitle>
                  <TimeBars daily={st.daily} monthly={st.monthly} withReject empty="No visit dates recorded yet." />
                </div>
              </>
            )}

            <div className="grid gap-8 lg:grid-cols-2">
              <div>
                <SubTitle hint="every cycle">Candidates by generation</SubTitle>
                <CompareTable rows={st.byGeneration} label="Generation" doneLabel="Results" withReject />
              </div>
              <div className="space-y-6">
                <div>
                  <SubTitle hint="pass rate per generation, oldest first">Pass rate trend</SubTitle>
                  <RateTrend rows={st.byGeneration} empty="Trends appear once a generation has home visit results." />
                </div>
              </div>
            </div>
            <div>
              <SubTitle hint="poverty category of the visited households, per generation">Eligibility trend</SubTitle>
              <ShareBars rows={st.eligibility.map((g) => ({ label: g.generation, total: g.total, parts: g.parts }))} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
