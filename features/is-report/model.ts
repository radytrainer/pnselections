/**
 * Information Sessions Report — the figures behind the printable page
 * (components/is-report/ISReportDocument.tsx) and the Word file (./docx.ts),
 * built from the cycle's sessions and their registrations.
 */
import { fmt, lines, paragraphs, pct, sectionNumber, type Count } from "@/features/exam-report/model";
import type { ISReportContent } from "./content";
import { presenterLabel, type InformationSession, type IsReportRegistration } from "@/services/informationSessionService";

export { fmt, lines, paragraphs, pct, sectionNumber, type Count };

export type Bar = { label: string; value: number };

export type SessionRow = {
  id: string;
  date: string | null;
  name: string;
  place: string;
  presenter: string;
  registrations: number;
  girls: number;
  boys: number;
  ngo: number;
  added: number;
};

export type GroupRow = { label: string; sessions: number; registrations: number; girls: number };

export type ISReportModel = {
  title: string;
  subtitle: string;
  cycleName: string;
  preparedBy: string;
  generatedOn: string;
  /** First and last session dates, if any session has one. */
  dates: { first: string; last: string } | null;
  sessions: SessionRow[];
  totals: {
    sessions: number;
    provinces: number;
    registrations: Count;
    ngo: number;
    /** Registrations that answered the NGO question. */
    ngoAnswered: number;
    added: number;
    perSession: number;
  };
  byPresenter: GroupRow[];
  bySessionProvince: GroupRow[];
  homeProvinces: Bar[];
  examCenters: Bar[];
  grades: Bar[];
  ages: Bar[];
  schools: { name: string; total: number; girls: number }[];
  ngos: Bar[];
  /** What staff wrote (title, texts, photos, extra sections). */
  content: ISReportContent;
};

export const TOP_SCHOOLS = 15;
export const DEFAULT_TITLE = "Information Sessions Report";
export const DEFAULT_SUBTITLE = "Outreach and student registration";
export const DEFAULT_PREPARED_BY = "Selection Team, Passerelles numériques Cambodia";

export function longDate(iso: string) {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function shortDate(iso: string | null) {
  return iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

export function describeDates(d: ISReportModel["dates"]) {
  if (!d) return null;
  return d.first === d.last ? longDate(d.first) : `${longDate(d.first)} – ${longDate(d.last)}`;
}

function count(list: { gender: string }[]): Count {
  const female = list.filter((r) => r.gender === "female").length;
  const male = list.filter((r) => r.gender === "male").length;
  return { total: list.length, female, male, other: list.length - female - male };
}

/** Bars sorted by value (largest first), "Not given" kept last. */
function tally(values: (string | null | undefined)[], missing = "Not given"): Bar[] {
  const map = new Map<string, number>();
  for (const v of values) {
    const key = v?.trim() || missing;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => (a.label === missing ? 1 : b.label === missing ? -1 : b.value - a.value || a.label.localeCompare(b.label)));
}

function ageAt(dob: string, on: string): number {
  const b = new Date(`${dob.slice(0, 10)}T00:00:00`);
  const d = new Date(on);
  let age = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age--;
  return age;
}

const NOT_RECORDED = "Not recorded";

function group(sessions: InformationSession[], key: (s: InformationSession) => string): GroupRow[] {
  const map = new Map<string, GroupRow>();
  for (const s of sessions) {
    const label = key(s);
    const row = map.get(label) ?? { label, sessions: 0, registrations: 0, girls: 0 };
    row.sessions++;
    row.registrations += s.registrations;
    row.girls += s.girls;
    map.set(label, row);
  }
  const last = (r: GroupRow) => (r.label === NOT_RECORDED ? 1 : 0);
  return [...map.values()].sort((a, b) => last(a) - last(b) || b.registrations - a.registrations || a.label.localeCompare(b.label));
}

export function buildISReportModel(cycleName: string, sessions: InformationSession[], regs: IsReportRegistration[], content: ISReportContent = {}): ISReportModel {
  const sorted = [...sessions].sort((a, b) => (a.session_date ?? "9999").localeCompare(b.session_date ?? "9999") || a.name.localeCompare(b.name));
  const dated = sorted.map((s) => s.session_date).filter((d): d is string => !!d);
  const sessionDate = new Map(sessions.map((s) => [s.id, s.session_date]));

  const ageBands = ["15 or younger", "16", "17", "18", "19", "20", "21 or older"];
  const ages = regs.map((r) => {
    if (!r.dob) return null;
    const a = ageAt(r.dob, sessionDate.get(r.session_id) ?? r.created_at);
    return a <= 15 ? ageBands[0] : a >= 21 ? ageBands[6] : String(a);
  });
  const ageTally = new Map(tally(ages).map((b) => [b.label, b.value]));

  const schoolMap = new Map<string, { name: string; total: number; girls: number }>();
  for (const r of regs) {
    const name = r.high_school?.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLowerCase();
    const row = schoolMap.get(key) ?? { name, total: 0, girls: 0 };
    row.total++;
    if (r.gender === "female") row.girls++;
    schoolMap.set(key, row);
  }

  const registrations = count(regs);
  const fromNgo = regs.filter((r) => r.from_ngo);

  return {
    title: content.title?.trim() || DEFAULT_TITLE,
    subtitle: content.subtitle?.trim() || DEFAULT_SUBTITLE,
    cycleName,
    preparedBy: content.preparedBy?.trim() || DEFAULT_PREPARED_BY,
    content,
    generatedOn: longDate(new Date().toISOString()),
    dates: dated.length ? { first: dated[0], last: dated[dated.length - 1] } : null,
    sessions: sorted.map((s) => ({
      id: s.id,
      date: s.session_date,
      name: s.name,
      place: [s.venue, s.province_name].filter(Boolean).join(", ") || "—",
      presenter: [presenterLabel(s.presenter_type), s.presenter_name].filter(Boolean).join(" · ") || "—",
      registrations: s.registrations,
      girls: s.girls,
      boys: s.boys,
      ngo: s.ngo ?? 0,
      added: s.added,
    })),
    totals: {
      sessions: sessions.length,
      provinces: new Set(sessions.map((s) => s.province_name).filter(Boolean)).size,
      registrations,
      ngo: fromNgo.length,
      ngoAnswered: regs.filter((r) => r.from_ngo !== null).length,
      added: regs.filter((r) => r.added).length,
      perSession: sessions.length ? Math.round((registrations.total / sessions.length) * 10) / 10 : 0,
    },
    byPresenter: group(sessions, (s) => presenterLabel(s.presenter_type) ?? NOT_RECORDED),
    bySessionProvince: group(sessions, (s) => s.province_name ?? NOT_RECORDED),
    homeProvinces: tally(regs.map((r) => r.province_name)),
    examCenters: tally(regs.map((r) => r.exam_center_name), "No exam center chosen"),
    grades: tally(regs.map((r) => (r.grade?.trim() ? (/^\d+$/.test(r.grade.trim()) ? `Grade ${r.grade.trim()}` : r.grade) : null))),
    ages: [...ageBands, "Not given"].map((label) => ({ label, value: ageTally.get(label) ?? 0 })),
    schools: [...schoolMap.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, TOP_SCHOOLS),
    ngos: tally(fromNgo.map((r) => r.ngo_name), "NGO not named"),
  };
}

/** One-paragraph summary used on the contents page and as the introduction. */
export function summarySentence(m: ISReportModel): string {
  const t = m.totals;
  if (!t.sessions) return `No information sessions have been recorded for ${m.cycleName} yet.`;
  const when = describeDates(m.dates);
  const parts = [
    `For ${m.cycleName}, Passerelles numériques Cambodia held ${fmt(t.sessions)} information session${t.sessions === 1 ? "" : "s"}${
      t.provinces ? ` in ${fmt(t.provinces)} province${t.provinces === 1 ? "" : "s"}` : ""
    }${when ? ` (${when})` : ""}.`,
  ];
  if (t.registrations.total) {
    parts.push(
      `${fmt(t.registrations.total)} students registered online, an average of ${fmt(t.perSession)} per session; ${pct(t.registrations.female, t.registrations.total)}% of them are girls.`,
    );
    if (t.ngo) parts.push(`${fmt(t.ngo)} registered through a partner NGO.`);
    parts.push(`${fmt(t.added)} (${pct(t.added, t.registrations.total)}%) have been added to the written-exam candidates.`);
  } else {
    parts.push("No student has registered yet.");
  }
  return parts.join(" ");
}

/** A report section in print order. Custom sections carry their id. */
export type ISSection = { key: string; n: string; title: string; customId?: string };

/** Which sections print, in order (shared by the printable page and the Word file so numbering matches). */
export function isReportSections(m: ISReportModel): ISSection[] {
  const t = (k: "intro" | "method" | "recommendations" | "conclusion") => m.content.texts?.[k]?.trim() ?? "";
  const list: Omit<ISSection, "n">[] = [
    ...(t("intro") || t("method") || m.content.photos?.intro?.length ? [{ key: "intro", title: "Introduction" }] : []),
    { key: "summary", title: "Summary" },
    { key: "sessions", title: "Sessions held" },
    { key: "registrants", title: "Who registered" },
    { key: "schools", title: "Schools and partner NGOs" },
    ...(m.content.custom ?? [])
      .filter((c) => c.title.trim() || c.text.trim() || c.photos?.length)
      .map((c) => ({ key: `custom-${c.id}`, title: c.title.trim() || "Untitled section", customId: c.id })),
    ...(lines(t("recommendations")).length ? [{ key: "recommendations", title: "Recommendations" }] : []),
    ...(t("conclusion") || m.content.photos?.conclusion?.length ? [{ key: "conclusion", title: "Conclusion" }] : []),
  ];
  return list.map((s, i) => ({ ...s, n: sectionNumber(i) }));
}
