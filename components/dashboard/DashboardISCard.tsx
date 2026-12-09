"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileBarChart, Megaphone } from "lucide-react";
import { CycleSelect } from "@/components/forms/CycleSelect";
import type { Cycle } from "@/services/lookupService";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Kpi, MiniBars, SubTitle } from "@/components/dashboard/StatBits";
import { useRole } from "@/hooks/useRole";
import { buildISReportModel, pct, shortDate } from "@/features/is-report/model";
import {
  getIsReportRegistrations,
  listInformationSessions,
  type InformationSession,
  type IsReportRegistration,
} from "@/services/informationSessionService";

/** Same roles as the information_sessions RLS policies (0061) and the IS page. */
const IS_ROLES = ["super_admin", "program_manager", "selection_team"];

/**
 * Information-session figures for the dashboard (one cycle): sessions held,
 * who registered (gender, grade, age, province, school, NGO) and how many
 * became exam candidates. Built with the IS Report's model, so the numbers
 * match the printed report.
 */
export function DashboardISCard({ cycleId: dashboardCycleId, cycles }: { cycleId: string; cycles: Cycle[] }) {
  const { role } = useRole();
  // Follows the dashboard's cycle; with "All cycles" it starts on the newest one. Can be changed here.
  const [picked, setPicked] = useState<{ for: string; id: string } | null>(null);
  const cycleId = picked?.for === dashboardCycleId ? picked.id : dashboardCycleId || cycles[0]?.id || "";
  const setCycleId = (id: string) => setPicked({ for: dashboardCycleId, id });
  const cycleName = cycles.find((c) => c.id === cycleId)?.name ?? "this cycle";
  const allowed = !!role && IS_ROLES.includes(role);
  const [data, setData] = useState<{ sessions: InformationSession[]; regs: IsReportRegistration[] } | null | undefined>(undefined);

  useEffect(() => {
    if (!allowed || !cycleId) return;
    let alive = true;
    setData(undefined);
    Promise.all([listInformationSessions(cycleId), getIsReportRegistrations(cycleId)])
      .then(([sessions, regs]) => alive && setData({ sessions, regs }))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [allowed, cycleId]);

  const m = useMemo(() => (data ? buildISReportModel(cycleName, data.sessions, data.regs) : null), [data, cycleName]);

  if (!allowed) return null;

  const empty = !m || (m.totals.sessions === 0 && m.totals.registrations.total === 0);
  const header = (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
      <div className="space-y-1.5">
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="size-5 text-muted-foreground" /> Information sessions
        </CardTitle>
        <CardDescription>
          Outreach and online registration
          {m?.dates ? ` · ${shortDate(m.dates.first)} – ${shortDate(m.dates.last)}` : ""}
        </CardDescription>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
        <CycleSelect cycles={cycles} value={cycleId} onChange={setCycleId} className="w-full sm:w-48" />
        {!empty && (
          <Link href={`/report/info-sessions/${cycleId}`} target="_blank" className="inline-flex items-center gap-1 text-primary hover:underline">
            <FileBarChart className="size-4" /> Full report
          </Link>
        )}
        <Link href="/info-sessions" className="inline-flex items-center gap-1 text-primary hover:underline">
          Open IS <ChevronRight className="size-4" />
        </Link>
      </div>
    </CardHeader>
  );

  if (!cycleId || data === undefined || !m || empty) {
    return (
      <Card>
        {header}
        <CardContent>
          {cycleId && data === undefined ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              {!cycleId
                ? "No selection cycle yet."
                : data === null
                  ? "Couldn't load the information-session figures. Check your connection and try again."
                  : `No information sessions or registrations for ${cycleName} yet. Pick another cycle above to see its figures.`}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const t = m.totals;
  const reg = t.registrations;
  const recent = [...m.sessions].filter((s) => s.date).slice(-5).reverse();

  return (
    <Card>
      {header}
      <CardContent className="space-y-8">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Sessions held" value={t.sessions} note={t.provinces ? `in ${t.provinces} province${t.provinces === 1 ? "" : "s"}` : undefined} />
          <Kpi label="Students registered" value={reg.total} note={t.sessions ? `${t.perSession} per session on average` : undefined} split={reg} />
          <Kpi label="Girls" value={reg.female} note={`${pct(reg.female, reg.total)}% of registrations`} />
          <Kpi label="Boys" value={reg.male} note={`${pct(reg.male, reg.total)}% of registrations${reg.other ? ` · ${reg.other} other/not given` : ""}`} />
          <Kpi label="Through a partner NGO" value={t.ngo} note={t.ngoAnswered ? `${pct(t.ngo, t.ngoAnswered)}% of those who answered` : undefined} />
          <Kpi label="Added as exam candidates" value={t.added} tone="good" note={`${pct(t.added, reg.total)}% of registrations`} />
        </dl>

        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <SubTitle>By grade</SubTitle>
            <MiniBars rows={m.grades} total={reg.total} limit={6} />
          </div>
          <div>
            <SubTitle hint="at the session date">By age</SubTitle>
            <MiniBars rows={m.ages.filter((a) => a.value > 0)} total={reg.total} color="var(--viz-3)" />
          </div>
          <div>
            <SubTitle hint="where students live">By home province</SubTitle>
            <MiniBars rows={m.homeProvinces} total={reg.total} limit={8} />
          </div>
          <div>
            <SubTitle hint="registrations, share of girls">Top high schools</SubTitle>
            <MiniBars rows={m.schools.map((s) => ({ label: s.name, value: s.total, extra: `${pct(s.girls, s.total)}% girls` }))} limit={6} color="var(--viz-2)" />
          </div>
          <div>
            <SubTitle hint="registrations per presenter">By who presented</SubTitle>
            <MiniBars
              rows={m.byPresenter.map((g) => ({ label: g.label, value: g.registrations, extra: `${g.sessions} session${g.sessions === 1 ? "" : "s"}` }))}
              color="var(--viz-3)"
            />
          </div>
          <div>
            <SubTitle hint="students referred">Partner NGOs</SubTitle>
            <MiniBars rows={m.ngos} total={t.ngo} limit={6} empty="No registrations through an NGO yet." color="var(--viz-2)" />
          </div>
        </div>

        {recent.length > 0 && (
          <div>
            <SubTitle hint="latest first">Recent sessions</SubTitle>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-left font-medium">Session</th>
                    <th className="px-3 py-2 text-right font-medium">Registered</th>
                    <th className="px-3 py-2 text-right font-medium">Girls</th>
                    <th className="px-3 py-2 text-right font-medium">Added to exam</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {recent.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{shortDate(s.date)}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{s.name}</span>
                        <span className="block text-xs text-muted-foreground">{s.place}</span>
                      </td>
                      <td className="px-3 py-2 text-right">{s.registrations}</td>
                      <td className="px-3 py-2 text-right">{s.girls}</td>
                      <td className="px-3 py-2 text-right">{s.added}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
