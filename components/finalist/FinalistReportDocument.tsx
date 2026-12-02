/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import type { StudentListItem } from "@/services/studentService";
import {
  BRAND,
  GENDERS,
  STUDENT_COLUMNS,
  VIEW_LABELS,
  fmt,
  kpis,
  pct,
  pctText,
  sections,
  studentRow,
  type Analysis,
  type BarRow,
  type FinalistView,
  type Section,
} from "@/features/finalist-report/model";

/**
 * The Finalists report as an A4 document (print view → "Save as PDF").
 * Page 1–2: letterhead, key figures, summary and charts. Then the student
 * list(s) as an appendix. Charts are HTML/CSS, so they stay sharp in the PDF.
 */
export const FINALIST_REPORT_CSS = `
.fr-doc { color: ${BRAND.ink}; font-family: Calibri, 'Segoe UI', system-ui, sans-serif; font-size: 9.5pt; line-height: 1.45; }
.fr-card { border: 1px solid ${BRAND.line}; border-radius: 6pt; padding: 9pt 11pt 10pt; break-inside: avoid; background: #fff; }
.fr-card h3 { margin: 0; font-size: 11pt; font-weight: 700; color: ${BRAND.navy}; }
.fr-card .fr-desc { margin: 1pt 0 7pt; font-size: 8pt; color: ${BRAND.muted}; }
.fr-bars { display: grid; grid-template-columns: minmax(0, 30mm) 1fr auto; column-gap: 7pt; row-gap: 4pt; align-items: center; font-size: 8.5pt; }
.fr-track { height: 6pt; border-radius: 3pt; background: #F1F5F9; overflow: hidden; }
.fr-fill { height: 100%; border-radius: 3pt; }
.fr-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.fr-table { width: 100%; border-collapse: collapse; font-size: 8pt; table-layout: fixed; }
.fr-table th { background: ${BRAND.navy}; color: #fff; font-weight: 600; text-align: left; padding: 3.5pt 4pt; font-size: 7pt; text-transform: uppercase; letter-spacing: .03em; }
.fr-table td { padding: 3pt 4pt; border-bottom: 1px solid ${BRAND.line}; vertical-align: top; overflow-wrap: anywhere; }
.fr-table tbody tr:nth-child(even) td { background: #F8FAFC; }
.fr-section-title { font-size: 12pt; font-weight: 700; color: ${BRAND.navy}; margin: 0 0 6pt; padding-bottom: 3pt; border-bottom: 1.5pt solid ${BRAND.orange}; }
@media print {
  .fr-break { break-before: page; }
  .fr-table thead { display: table-header-group; }
  .fr-table tr { break-inside: avoid; }
  .fr-section-title { break-after: avoid; }
}
`;

export type FinalistReportDoc = {
  view: FinalistView;
  cycleLabel: string;
  generatedBy: string;
  generatedAt: Date;
  analysis: Analysis;
  /** Students listed in the appendix, one table per list. */
  lists: { title: string; students: StudentListItem[] }[];
};

function Letterhead({ doc }: { doc: FinalistReportDoc }) {
  return (
    <header>
      <div className="flex items-end justify-between gap-6 pb-2.5">
        <img src="/brand/pn-logo.png" alt="Passerelles numériques" style={{ height: "15mm", width: "auto" }} />
        <div className="text-right">
          <p style={{ fontSize: "7.5pt", letterSpacing: ".18em", textTransform: "uppercase", color: BRAND.orange, fontWeight: 700 }}>
            Scholarship Selection Tracker
          </p>
          <h1 style={{ margin: 0, fontSize: "20pt", lineHeight: 1.1, fontWeight: 800, color: BRAND.navy }}>Finalists Report</h1>
          <p style={{ fontSize: "9pt", color: BRAND.muted }}>
            {doc.cycleLabel} · {VIEW_LABELS[doc.view]}
          </p>
        </div>
      </div>
      <div style={{ height: "3pt", background: `linear-gradient(90deg, ${BRAND.navy} 0 70%, ${BRAND.orange} 70% 85%, ${BRAND.cyan} 85%)` }} />
      <div className="mt-1.5 flex justify-between" style={{ fontSize: "7.5pt", color: BRAND.muted }}>
        <span>
          Generated {doc.generatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
          {doc.generatedBy ? ` by ${doc.generatedBy}` : ""}
        </span>
        <span style={{ fontWeight: 700, color: BRAND.navy }}>CONFIDENTIAL</span>
      </div>
    </header>
  );
}

function KpiTiles({ doc }: { doc: FinalistReportDoc }) {
  const tiles = kpis(doc.analysis, VIEW_LABELS[doc.view]);
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((k, i) => {
        const accent = k.warning ? "#D97706" : i === 0 ? BRAND.orange : BRAND.cyan;
        const dark = i === 0;
        return (
          <div
            key={k.label}
            style={{
              borderTop: `2.5pt solid ${accent}`,
              borderRadius: "4pt",
              padding: "5pt 8pt 6pt",
              background: dark ? BRAND.navy : k.warning ? "#FEF3C7" : BRAND.soft,
              color: dark ? "#fff" : BRAND.navy,
            }}
          >
            <div style={{ fontSize: "7pt", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", opacity: dark ? 0.85 : 1, color: dark ? "#fff" : BRAND.muted }}>
              {k.label}
            </div>
            <div style={{ fontSize: "18pt", fontWeight: 800, lineHeight: 1.15, fontVariantNumeric: "tabular-nums", color: dark ? "#fff" : k.warning ? "#B45309" : BRAND.navy }}>
              {k.value}
            </div>
            <div style={{ fontSize: "7.5pt", color: dark ? "rgb(255 255 255 / .8)" : BRAND.muted }}>{k.detail}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Plain-language summary of the numbers, for readers who skip the charts. */
function summaryPoints(doc: FinalistReportDoc): string[] {
  const r = doc.analysis;
  const list = VIEW_LABELS[doc.view].toLowerCase();
  const out: string[] = [];
  out.push(
    `The ${list} has ${fmt(r.total)} students: ${fmt(r.gender.female)} female (${pctText(r.gender.female, r.total)}), ${fmt(r.gender.male)} male (${pctText(r.gender.male, r.total)})` +
      (r.gender["lgbtqia+"] ? ` and ${fmt(r.gender["lgbtqia+"])} LGBTQIA+.` : "."),
  );
  const poorTop = ["A+", "A"].reduce((s, l) => s + (r.poor[l] ?? 0), 0);
  out.push(`${fmt(poorTop)} students (${pctText(poorTop, r.total)}) are rated A+ or A, the two poorest levels${r.poorNotSet ? `; ${fmt(r.poorNotSet)} have no poor level set yet` : ""}.`);
  const withNgo = r.total - r.noNgo;
  out.push(`${fmt(withNgo)} students (${pctText(withNgo, r.total)}) were referred by ${fmt(r.ngos.size)} NGO partner${r.ngos.size === 1 ? "" : "s"}.`);
  out.push(
    `${pct(r.major.science, r.total)}% follow the science track and ${pct(r.major.social_science, r.total)}% social science` +
      (r.major.none ? `; ${fmt(r.major.none)} not reported.` : "."),
  );
  const topProv = [...r.provinces.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topProv) out.push(`Students come from ${fmt(r.provinces.size)} provinces; the largest group is ${topProv[0]} with ${fmt(topProv[1])} (${pctText(topProv[1], r.total)}).`);
  out.push(r.outOfRange > 0 ? `${fmt(r.outOfRange)} student${r.outOfRange === 1 ? " is" : "s are"} outside the eligible age range and should be reviewed.` : "Every student is within the eligible age range.");
  return out;
}

function Card({ title, description, children, className = "" }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`fr-card ${className}`}>
      <h3>{title}</h3>
      {description && <p className="fr-desc">{description}</p>}
      {children}
    </section>
  );
}

function Bars({ rows, total }: { rows: BarRow[]; total: number }) {
  if (total === 0) return <p style={{ color: BRAND.muted }}>No data yet</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="fr-bars">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <span style={{ color: row.muted ? BRAND.muted : BRAND.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {row.label}
            {row.note && <span style={{ color: BRAND.warning, fontSize: "7pt" }}> · {row.note}</span>}
          </span>
          <span className="fr-track">
            <span
              className="fr-fill block"
              style={{ width: `${row.value > 0 ? Math.max(2, (row.value / max) * 100) : 0}%`, background: row.muted ? BRAND.mutedBar : BRAND.navy }}
            />
          </span>
          <span className="fr-num">
            <b>{fmt(row.value)}</b> <span style={{ color: BRAND.muted, fontSize: "7.5pt" }}>{pctText(row.value, total)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function GenderCard({ r }: { r: Analysis }) {
  return (
    <Card title="Gender" description="Split of the list, and by NGO referral">
      <div className="flex h-[7pt] w-full gap-[1.5pt] overflow-hidden rounded-full">
        {GENDERS.filter((g) => r.gender[g.key] > 0).map((g) => (
          <span key={g.key} className="h-full" style={{ width: `${(r.gender[g.key] / r.total) * 100}%`, background: g.color }} />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {GENDERS.map((g) => (
          <div key={g.key} style={{ border: `1px solid ${BRAND.line}`, borderRadius: "4pt", padding: "3pt 6pt" }}>
            <div className="flex items-center gap-1" style={{ fontSize: "7.5pt", color: BRAND.muted }}>
              <span className="inline-block size-[6pt] rounded-full" style={{ background: g.color }} />
              {g.label}
            </div>
            <div style={{ fontSize: "12pt", fontWeight: 700 }}>
              {fmt(r.gender[g.key])} <span style={{ fontSize: "7.5pt", fontWeight: 400, color: BRAND.muted }}>{pctText(r.gender[g.key], r.total)}</span>
            </div>
          </div>
        ))}
      </div>
      <table className="mt-2 w-full" style={{ fontSize: "8pt", fontVariantNumeric: "tabular-nums" }}>
        <thead>
          <tr style={{ color: BRAND.muted, borderBottom: `1px solid ${BRAND.line}` }}>
            <th />
            {GENDERS.map((g) => (
              <th key={g.key} className="text-right font-semibold">
                {g.label}
              </th>
            ))}
            <th className="text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Referred by NGO", r.genderNgo.ngo],
              ["No NGO", r.genderNgo.none],
            ] as const
          ).map(([label, row]) => (
            <tr key={label} style={{ borderBottom: `1px solid ${BRAND.line}` }}>
              <td style={{ color: BRAND.muted, padding: "2.5pt 0" }}>{label}</td>
              {GENDERS.map((g) => (
                <td key={g.key} className="text-right">
                  {fmt(row[g.key] ?? 0)}
                </td>
              ))}
              <td className="text-right font-bold">{fmt(GENDERS.reduce((s, g) => s + (row[g.key] ?? 0), 0))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function SectionCard({ s, className }: { s: Section; className?: string }) {
  return (
    <Card title={s.title} description={s.description} className={className}>
      <Bars rows={s.rows} total={s.total} />
    </Card>
  );
}

function StudentTable({ title, students }: { title: string; students: StudentListItem[] }) {
  // with the 4% "#" column these add up to 100%
  const widths = ["9%", "17%", "7%", "5%", "11%", "13%", "12%", "8%", "6%", "8%"];
  return (
    <section className="fr-break">
      <h2 className="fr-section-title">
        {title} <span style={{ fontWeight: 400, fontSize: "9pt", color: BRAND.muted }}>· {fmt(students.length)} students</span>
      </h2>
      {students.length === 0 ? (
        <p style={{ color: BRAND.muted }}>No students on this list.</p>
      ) : (
        <table className="fr-table">
          <colgroup>
            <col style={{ width: "4%" }} />
            {widths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th>#</th>
              {STUDENT_COLUMNS.map((c) => (
                <th key={c.key}>{c.key === "certificate" ? "Pov. cert." : c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((s, i) => {
              const row = studentRow(s);
              return (
                <tr key={s.id}>
                  <td style={{ color: BRAND.muted }}>{i + 1}</td>
                  {STUDENT_COLUMNS.map((c) => (
                    <td key={c.key} style={c.key === "name" ? { fontWeight: 600 } : undefined}>
                      {row[c.key] ?? ""}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function FinalistReportDocument({ doc }: { doc: FinalistReportDoc }) {
  const r = doc.analysis;
  const secs = sections(r, { ngos: 10, provinces: 25 });
  const byKey = Object.fromEntries(secs.map((s) => [s.key, s]));
  return (
    <div className="fr-doc">
      <style>{FINALIST_REPORT_CSS}</style>
      <Letterhead doc={doc} />

      {r.total === 0 ? (
        <p className="py-16 text-center" style={{ color: BRAND.muted }}>
          No students on the {VIEW_LABELS[doc.view].toLowerCase()} yet.
        </p>
      ) : (
        <>
          <div className="mt-4">
            <KpiTiles doc={doc} />
          </div>

          <section className="mt-4" style={{ background: BRAND.soft, borderLeft: `3pt solid ${BRAND.navy}`, borderRadius: "4pt", padding: "7pt 10pt" }}>
            <h2 style={{ margin: "0 0 3pt", fontSize: "10.5pt", fontWeight: 700, color: BRAND.navy }}>Summary</h2>
            <ul style={{ margin: 0, paddingLeft: "12pt", listStyle: "disc" }}>
              {summaryPoints(doc).map((p) => (
                <li key={p} style={{ marginBottom: "1.5pt" }}>
                  {p}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <GenderCard r={r} />
            <SectionCard s={byKey.poor} />
            <SectionCard s={byKey.major} />
            <SectionCard s={byKey.cert} />
            <SectionCard s={byKey.age} />
            <SectionCard s={byKey.ngo} />
            <SectionCard s={byKey.province} className="col-span-2" />
          </div>

          {/* Sign-off */}
          <div className="mt-6 grid grid-cols-2 gap-10" style={{ breakInside: "avoid", fontSize: "8.5pt" }}>
            {["Prepared by", "Approved by"].map((l) => (
              <div key={l}>
                <div style={{ color: BRAND.muted }}>{l}</div>
                <div style={{ borderBottom: `1px solid ${BRAND.ink}`, height: "14mm" }} />
                <div className="mt-1 flex justify-between" style={{ color: BRAND.muted }}>
                  <span>Name &amp; signature</span>
                  <span>Date</span>
                </div>
              </div>
            ))}
          </div>

          {doc.lists.map((l) => (
            <StudentTable key={l.title} title={`Appendix · ${l.title}`} students={l.students} />
          ))}
        </>
      )}
    </div>
  );
}
