import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Small building blocks shared by the dashboard's exam and information-session cards. */

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** A headline number with an optional note and girls/boys split under it. */
export function Kpi({
  label,
  value,
  note,
  split,
  tone,
}: {
  label: string;
  value: number | string;
  note?: string;
  split?: { female: number; male: number };
  tone?: "good" | "bad";
}) {
  return (
    <div className="min-w-0 rounded-lg border bg-muted/20 px-3 py-2.5">
      <dt className="truncate text-xs font-medium text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-2xl font-semibold tracking-tight tabular-nums",
          tone === "good" && "text-emerald-700 dark:text-emerald-400",
          tone === "bad" && "text-rose-700 dark:text-rose-400",
        )}
      >
        {typeof value === "number" ? fmt(value) : value}
      </dd>
      {note && (
        <dd className="truncate text-xs text-muted-foreground" title={note}>
          {note}
        </dd>
      )}
      {split && (
        <dd className="mt-1 flex gap-2.5 text-xs text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span className="size-1.5 rounded-full" style={{ background: "var(--viz-2)" }} aria-hidden />F {fmt(split.female)}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-1.5 rounded-full" style={{ background: "var(--viz-1)" }} aria-hidden />M {fmt(split.male)}
          </span>
        </dd>
      )}
    </div>
  );
}

export function SubTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <p className="mb-3 text-sm font-medium">
      {children}
      {hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}
    </p>
  );
}

/** Passed vs failed on one bar, labelled with counts and shares (never color alone). */
export function PassFailBar({ label, passed, failed, note }: { label: string; passed: number; failed: number; note?: string }) {
  const total = passed + failed;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          <span className="font-medium text-emerald-700 dark:text-emerald-400">Passed {fmt(passed)}</span> ({share(passed, total)}%) ·{" "}
          <span className="font-medium text-rose-700 dark:text-rose-400">Failed {fmt(failed)}</span> ({share(failed, total)}%)
        </span>
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${passed} passed, ${failed} failed`}>
        <div className="h-full" style={{ background: "var(--viz-good)", width: `${total ? (passed / total) * 100 : 0}%` }} />
        <div className="h-full" style={{ background: "var(--viz-critical)", width: `${total ? (failed / total) * 100 : 0}%` }} />
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Ranked horizontal bars: label, bar scaled to the largest value, count and share of the total. */
export function MiniBars({
  rows,
  total,
  limit,
  empty = "No data yet.",
  color = "var(--viz-1)",
  wideLabels = false,
}: {
  rows: { label: string; value: number; extra?: string }[];
  total?: number;
  limit?: number;
  empty?: string;
  color?: string;
  /** Long labels (e.g. "Failed Mathematics and Logical Reasoning") get more room and wrap instead of being cut. */
  wideLabels?: boolean;
}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...shown.map((r) => r.value));
  const sum = total ?? rows.reduce((n, r) => n + r.value, 0);
  if (!shown.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-2">
      {shown.map((r) => (
        <li
          key={r.label}
          className={cn(
            "grid items-center gap-2 text-sm",
            wideLabels ? "grid-cols-[minmax(0,12rem)_1fr_auto] sm:grid-cols-[minmax(0,17rem)_1fr_auto]" : "grid-cols-[minmax(0,9rem)_1fr_auto] sm:grid-cols-[minmax(0,11rem)_1fr_auto]",
          )}
        >
          <span className={cn("text-muted-foreground", wideLabels ? "leading-tight" : "truncate")} title={r.label}>
            {r.label}
          </span>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
          <span className="w-24 text-right tabular-nums">
            <span className="font-medium">{fmt(r.value)}</span> <span className="text-xs text-muted-foreground">{r.extra ?? `${share(r.value, sum)}%`}</span>
          </span>
        </li>
      ))}
      {limit && rows.length > limit && <li className="text-xs text-muted-foreground">+ {rows.length - limit} more</li>}
    </ul>
  );
}
