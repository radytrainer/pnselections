"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { GroupRow, TimeRow } from "@/features/dashboard/stageStats";

/** Chart pieces for the dashboard's Motivation Interview and Home Visit cards. */

const fmt = (n: number) => n.toLocaleString("en-US");
const SERIES = [
  { key: "pass", label: "Passed", color: "var(--viz-good)" },
  { key: "fail", label: "Failed", color: "var(--viz-critical)" },
  { key: "reject", label: "Rejected", color: "var(--viz-warning)" },
] as const;

/** Stacked columns per day or month, with a Daily / Monthly switch. */
export function TimeBars({
  daily,
  monthly,
  withReject = false,
  empty,
  labels,
}: {
  daily: TimeRow[];
  monthly: TimeRow[];
  withReject?: boolean;
  empty: string;
  /** Rename the series, e.g. { pass: "Selected", fail: "Not selected", reject: "Waitlisted" }. */
  labels?: Partial<Record<"pass" | "fail" | "reject", string>>;
}) {
  const [mode, setMode] = useState<"daily" | "monthly">("monthly");
  const rows = mode === "daily" ? daily : monthly;
  const series = SERIES.filter((s) => withReject || s.key !== "reject").map((s) => ({ ...s, label: labels?.[s.key] ?? s.label }));
  const total = (r: TimeRow) => series.reduce((n, s) => n + r[s.key], 0);
  const peak = Math.max(1, ...rows.map(total));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
              {s.label}
            </span>
          ))}
        </div>
        <div className="inline-flex rounded-md border p-0.5 text-xs" role="tablist">
          {(["daily", "monthly"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("rounded px-2.5 py-1 capitalize", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="flex h-44 min-w-full items-end gap-1.5" style={{ width: Math.max(rows.length * 34, 0) }}>
            {rows.map((r) => (
              <div key={r.key} className="flex h-full min-w-[26px] flex-1 flex-col items-center justify-end" title={`${r.label}: ${series.map((s) => `${s.label} ${r[s.key]}`).join(", ")}`}>
                <span className="mb-0.5 text-[10px] font-medium tabular-nums">{fmt(total(r))}</span>
                <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(total(r) / peak) * 80}%` }}>
                  {series.map((s) => (r[s.key] ? <div key={s.key} style={{ height: `${(r[s.key] / total(r)) * 100}%`, background: s.color }} /> : null))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1 flex min-w-full gap-1.5 border-t pt-1" style={{ width: Math.max(rows.length * 34, 0) }}>
            {rows.map((r) => (
              <span key={r.key} className="min-w-[26px] flex-1 truncate text-center text-[10px] text-muted-foreground" title={r.label}>
                {r.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Side-by-side comparison (province, center, team, generation). */
export function CompareTable({
  rows,
  label,
  doneLabel,
  withReject = false,
  limit,
}: {
  rows: GroupRow[];
  label: string;
  doneLabel: string;
  withReject?: boolean;
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No data yet.</p>;
  const shown = limit && !all ? rows.slice(0, limit) : rows;
  const rate = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "—");
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{label}</th>
              <th className="px-3 py-2 text-right font-medium">{doneLabel}</th>
              <th className="px-3 py-2 text-right font-medium">Passed</th>
              <th className="px-3 py-2 text-right font-medium">Failed</th>
              {withReject && <th className="px-3 py-2 text-right font-medium">Rejected</th>}
              <th className="px-3 py-2 text-right font-medium">Pending</th>
              <th className="px-3 py-2 text-right font-medium">Girls · Boys</th>
              <th className="w-40 px-3 py-2 text-left font-medium">Pass rate</th>
            </tr>
          </thead>
          <tbody className="divide-y tabular-nums">
            {shown.map((r) => (
              <tr key={r.label}>
                <td className="px-3 py-2 font-medium">{r.label}</td>
                <td className="px-3 py-2 text-right font-semibold">{fmt(r.done)}</td>
                <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">{fmt(r.pass)}</td>
                <td className="px-3 py-2 text-right text-rose-700 dark:text-rose-400">
                  {fmt(r.fail)} <span className="text-xs text-muted-foreground">{rate(r.fail, r.done)}</span>
                </td>
                {withReject && (
                  <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-400">
                    {fmt(r.reject)} <span className="text-xs text-muted-foreground">{rate(r.reject, r.done)}</span>
                  </td>
                )}
                <td className="px-3 py-2 text-right text-muted-foreground">{fmt(r.pending)}</td>
                <td className="px-3 py-2 text-right">
                  {fmt(r.girls)} · {fmt(r.boys)}
                </td>
                <td className="px-3 py-2">
                  {r.passRate === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${r.passRate}%`, background: "var(--viz-good)" }} />
                      </div>
                      <span className="w-12 text-right text-xs font-medium">{r.passRate}%</span>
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

/** Pass rate per generation as a simple trend line of bars (oldest → newest). */
export function RateTrend({ rows, empty }: { rows: GroupRow[]; empty: string }) {
  const withRate = rows.filter((r) => r.passRate !== null);
  if (!withRate.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="flex h-36 items-end gap-3">
      {withRate.map((r) => (
        <div key={r.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${r.label}: ${r.passRate}% of ${r.done}`}>
          <span className="mb-0.5 text-xs font-semibold tabular-nums">{r.passRate}%</span>
          <div className="w-full max-w-14 rounded-t" style={{ height: `${Math.max(2, r.passRate! * 0.8)}%`, background: "var(--viz-1)" }} />
          <span className="mt-1 w-full truncate text-center text-[11px] text-muted-foreground">{r.label}</span>
          <span className="text-[10px] text-muted-foreground tabular-nums">n={fmt(r.done)}</span>
        </div>
      ))}
    </div>
  );
}

const PART_COLORS = ["var(--viz-good)", "var(--viz-1)", "var(--viz-3)", "var(--viz-warning)"];

/** One 100% bar per row, split into labelled parts (e.g. poverty category per generation). */
export function ShareBars({ rows }: { rows: { label: string; total: number; parts: { label: string; value: number }[] }[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No home visits recorded yet.</p>;
  const legend = rows[0].parts.map((p) => p.label);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {legend.map((l, i) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: PART_COLORS[i % PART_COLORS.length] }} aria-hidden />
            {l}
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.label} className="space-y-1">
          <div className="flex justify-between text-sm">
            <span className="font-medium">{r.label}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{fmt(r.total)} households</span>
          </div>
          <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${r.label}: ${r.parts.map((p) => `${p.label} ${p.value}`).join(", ")}`}>
            {r.parts.map((p, i) =>
              p.value ? (
                <div key={p.label} title={`${p.label}: ${p.value} (${Math.round((p.value / r.total) * 100)}%)`} style={{ width: `${(p.value / r.total) * 100}%`, background: PART_COLORS[i % PART_COLORS.length] }} />
              ) : null,
            )}
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">{r.parts.map((p) => `${p.label} ${Math.round((p.value / (r.total || 1)) * 100)}%`).join(" · ")}</p>
        </div>
      ))}
    </div>
  );
}
