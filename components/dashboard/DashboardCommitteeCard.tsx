"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Gavel } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Kpi, MiniBars, SubTitle } from "@/components/dashboard/StatBits";
import { TimeBars } from "@/components/dashboard/StageBits";
import { useStageResults } from "@/components/dashboard/useStageResults";
import { buildCommitteeStats, pct, type CommitteeRow } from "@/features/dashboard/stageStats";
import type { Cycle } from "@/services/lookupService";

const fmt = (n: number) => n.toLocaleString("en-US");

/** Selected / waitlisted / not selected on one bar (labelled, never color alone). */
function DecisionBar({ label, selected, waitlisted, notSelected }: { label: string; selected: number; waitlisted: number; notSelected: number }) {
  const total = selected + waitlisted + notSelected;
  const parts = [
    { name: "Selected", v: selected, color: "var(--viz-good)", cls: "text-emerald-700 dark:text-emerald-400" },
    { name: "Waitlisted", v: waitlisted, color: "var(--viz-warning)", cls: "text-amber-700 dark:text-amber-400" },
    { name: "Not selected", v: notSelected, color: "var(--viz-critical)", cls: "text-rose-700 dark:text-rose-400" },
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
                {p.name} {fmt(p.v)}
              </span>{" "}
              ({pct(p.v, total)}%)
            </span>
          ))}
        </span>
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${selected} selected, ${waitlisted} waitlisted, ${notSelected} not selected`}>
        {parts.map((p) => (
          <div key={p.name} className="h-full" style={{ background: p.color, width: `${total ? (p.v / total) * 100 : 0}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Committee results side by side (gender, province, NGO, poverty level, generation…). */
function CommitteeTable({ rows, label, limit }: { rows: CommitteeRow[]; label: string; limit?: number }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No committee cases yet.</p>;
  const shown = limit && !all ? rows.slice(0, limit) : rows;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{label}</th>
              <th className="px-3 py-2 text-right font-medium">Students</th>
              <th className="px-3 py-2 text-right font-medium">Selected</th>
              <th className="px-3 py-2 text-right font-medium">Waitlisted</th>
              <th className="px-3 py-2 text-right font-medium">Not selected</th>
              <th className="px-3 py-2 text-right font-medium">Declined</th>
              <th className="px-3 py-2 text-right font-medium">Awaiting</th>
              <th className="px-3 py-2 text-right font-medium">Selected F · M</th>
              <th className="px-3 py-2 text-right font-medium">Avg vote</th>
              <th className="w-36 px-3 py-2 text-left font-medium">Selection rate</th>
            </tr>
          </thead>
          <tbody className="divide-y tabular-nums">
            {shown.map((r) => (
              <tr key={r.label}>
                <td className="px-3 py-2 font-medium">{r.label}</td>
                <td className="px-3 py-2 text-right font-semibold">{fmt(r.cases)}</td>
                <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">{fmt(r.selected)}</td>
                <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-400">{fmt(r.waitlisted)}</td>
                <td className="px-3 py-2 text-right text-rose-700 dark:text-rose-400">{fmt(r.notSelected)}</td>
                <td className="px-3 py-2 text-right">{fmt(r.declined)}</td>
                <td className="px-3 py-2 text-right text-muted-foreground">{fmt(r.pending)}</td>
                <td className="px-3 py-2 text-right">
                  {fmt(r.selectedGirls)} · {fmt(r.selectedBoys)}
                </td>
                <td className="px-3 py-2 text-right">{r.avgVote === null ? <span className="text-muted-foreground">—</span> : `${r.avgVote} / 5`}</td>
                <td className="px-3 py-2">
                  {r.selectionRate === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${r.selectionRate}%`, background: "var(--viz-good)" }} />
                      </div>
                      <span className="w-12 text-right text-xs font-medium">{r.selectionRate}%</span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit && rows.length > limit && (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-xs font-medium text-primary hover:underline">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}

/**
 * Committee figures for the dashboard: decisions, selection rates, member
 * votes, and breakdowns by gender, province, NGO, poverty level and
 * generation. Follows the dashboard's cycle; the generation comparison
 * always covers every cycle.
 */
export function DashboardCommitteeCard({ cycleId, cycles }: { cycleId: string; cycles: Cycle[] }) {
  const { allowed, data, failed } = useStageResults();
  const st = useMemo(() => (data ? buildCommitteeStats(data, cycleId, cycles) : null), [data, cycleId, cycles]);
  if (!allowed) return null;
  const scope = cycleId ? (cycles.find((c) => c.id === cycleId)?.name ?? "this cycle") : "all cycles";
  const selectedAll = st ? { total: st.selected.total + st.declined.total, female: st.selected.female + st.declined.female, male: st.selected.male + st.declined.male } : null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <Gavel className="size-5 text-muted-foreground" /> Committee
          </CardTitle>
          <CardDescription>
            Committee decisions for {scope}. Students = cases with the committee (decided or awaiting a decision). Selected includes students who later declined; not
            selected = rejected or eliminated.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
          <Link href="/finalist" className="inline-flex items-center gap-1 text-primary hover:underline">
            Finalists <ChevronRight className="size-4" />
          </Link>
          <Link href="/committee/queue" className="inline-flex items-center gap-1 text-primary hover:underline">
            Open Committees <ChevronRight className="size-4" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-8">
        {!st || !selectedAll ? (
          failed ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load the committee figures. Check your connection and try again.</p>
          ) : (
            <Skeleton className="h-40 w-full" />
          )
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
              <Kpi label="Students" value={st.cases.total} note="With the committee" split={st.cases} />
              <Kpi label="Decided" value={st.decided.total} note={st.cases.total ? `${pct(st.decided.total, st.cases.total)}% of cases` : undefined} split={st.decided} />
              <Kpi label="Selected" value={selectedAll.total} tone="good" note={st.selectionRate !== null ? `${st.selectionRate}% selection rate` : undefined} split={selectedAll} />
              <Kpi label="Waitlisted" value={st.waitlisted.total} note={st.waitlistRate !== null ? `${st.waitlistRate}% of decided` : undefined} split={st.waitlisted} />
              <Kpi label="Not selected" value={st.notSelected.total} tone="bad" note={st.notSelectedRate !== null ? `${st.notSelectedRate}% of decided` : undefined} split={st.notSelected} />
              <Kpi label="Declined" value={st.declined.total} note="Selected, then turned it down" split={st.declined} />
              <Kpi label="Awaiting decision" value={st.pending.total} split={st.pending} />
              <Kpi
                label="Average vote"
                value={st.avgVote !== null ? `${st.avgVote} / 5` : "—"}
                note={st.voted ? `${fmt(st.voted)} cases voted · ${st.avgVotesPerCase} votes each` : "No votes yet"}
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

            {!st.cases.total ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No students have reached the committee for {scope} yet. Figures appear here once home visits are done and decisions are recorded.
              </p>
            ) : (
              <>
                <div className="grid gap-8 lg:grid-cols-2">
                  <div className="space-y-4">
                    <SubTitle hint="of decided cases">Decision</SubTitle>
                    <DecisionBar label="All students" selected={selectedAll.total} waitlisted={st.waitlisted.total} notSelected={st.notSelected.total} />
                    <DecisionBar label="Girls" selected={selectedAll.female} waitlisted={st.waitlisted.female} notSelected={st.notSelected.female} />
                    <DecisionBar label="Boys" selected={selectedAll.male} waitlisted={st.waitlisted.male} notSelected={st.notSelected.male} />
                  </div>
                  <div className="space-y-6">
                    <div>
                      <SubTitle hint="every case">Decision breakdown</SubTitle>
                      <MiniBars rows={st.byDecision} wideLabels />
                    </div>
                    <div>
                      <SubTitle hint="selected students">Gender of the selected</SubTitle>
                      <MiniBars
                        rows={[
                          { label: "Female", value: selectedAll.female, extra: `${pct(selectedAll.female, selectedAll.total)}%` },
                          { label: "Male", value: selectedAll.male, extra: `${pct(selectedAll.male, selectedAll.total)}%` },
                        ]}
                        color="var(--viz-2)"
                        empty="Nobody selected yet."
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-8 lg:grid-cols-2">
                  <div>
                    <SubTitle hint="students, selection rate">By home province</SubTitle>
                    <MiniBars
                      rows={st.byProvince.map((r) => ({ label: r.label, value: r.cases, extra: r.selectionRate !== null ? `${r.selectionRate}% sel.` : "pending" }))}
                      limit={8}
                      color="var(--viz-3)"
                    />
                  </div>
                  <div>
                    <SubTitle hint="students, selection rate">By referring NGO</SubTitle>
                    <MiniBars rows={st.byNgo.map((r) => ({ label: r.label, value: r.cases, extra: r.selectionRate !== null ? `${r.selectionRate}% sel.` : "pending" }))} limit={8} />
                  </div>
                </div>

                <div>
                  <SubTitle hint="side by side">By gender</SubTitle>
                  <CommitteeTable rows={st.byGender} label="Gender" />
                </div>
                <div>
                  <SubTitle hint="side by side">Comparison between provinces</SubTitle>
                  <CommitteeTable rows={st.byProvince} label="Province" limit={10} />
                </div>

                <div className="grid gap-8 xl:grid-cols-2">
                  <div>
                    <SubTitle hint="from the home visit">By poverty category</SubTitle>
                    <CommitteeTable rows={st.byCategory} label="Category" />
                  </div>
                  <div>
                    <SubTitle hint="given by the committee">By poverty level</SubTitle>
                    <CommitteeTable rows={st.byPoorLevel} label="Level" />
                  </div>
                </div>

                <div className="grid gap-8 lg:grid-cols-2">
                  <div>
                    <SubTitle hint="1–5, average per case">Member votes</SubTitle>
                    <dl className="mb-4 grid grid-cols-2 gap-3">
                      <Kpi label="Avg vote · selected" value={st.voteBySelected !== null ? `${st.voteBySelected} / 5` : "—"} tone="good" />
                      <Kpi label="Avg vote · not selected" value={st.voteByNotSelected !== null ? `${st.voteByNotSelected} / 5` : "—"} tone="bad" />
                    </dl>
                    <MiniBars
                      rows={st.members.map((m) => ({ label: m.name, value: m.votes, extra: m.avgVote !== null ? `avg ${m.avgVote}` : undefined }))}
                      limit={10}
                      empty="No member has voted yet."
                    />
                  </div>
                  <div>
                    <SubTitle hint="by decision date">Daily and monthly decisions</SubTitle>
                    <TimeBars
                      daily={st.daily}
                      monthly={st.monthly}
                      withReject
                      labels={{ pass: "Selected", fail: "Not selected", reject: "Waitlisted" }}
                      empty="No decision dates recorded yet."
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <SubTitle hint="every cycle, oldest first">Candidates by generation</SubTitle>
              <CommitteeTable rows={st.byGeneration} label="Generation" />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
