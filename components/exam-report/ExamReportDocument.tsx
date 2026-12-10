/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { reportPhotoUrl } from "@/services/annualReportService";
import type { ReportPhoto } from "@/features/exam-report/content";
import { bandBelowMinimum, bandPctLabel, bandPointsLabel, describeDates, distributionFinding, DISTRIBUTION_HOW_TO_READ, DISTRIBUTION_LEAD, fmt, keyFindings, lines, paragraphs, pct, placeHowToRead, reportSections, ruleFindings, RULES_HOW_TO_READ, sectionNumber, subjectFindings, SUBJECTS_HOW_TO_READ, summarySentence, type Count, type ExamReportModel, type PlaceRow, type Stat, type SubjectRow } from "@/features/exam-report/model";

/**
 * The Exam Report as A4 pages, used by the editor preview (Written Exams →
 * Report) and the print view (/report/exams/[cycleId]) whose "Save as PDF"
 * gives the PDF. Passerelles numériques Classic colours.
 */
export const T = {
  navy: "#00427A",
  orange: "#F28C28",
  cyan: "#1BA1E2",
  ink: "#1E293B",
  muted: "#64748B",
  line: "#E2E8F0",
  soft: "#EEF4FA",
  red: "#DC2626",
  green: "#16A34A",
};

export const REPORT_CSS = `
.er-doc { color: ${T.ink}; font-family: "Segoe UI", system-ui, -apple-system, "Noto Sans Khmer", sans-serif; font-size: 10.5pt; line-height: 1.55; }
.er-doc p { margin: 0 0 8pt; text-align: justify; hyphens: auto; }
.er-sheet { background: #fff; width: 210mm; min-height: 297mm; padding: 16mm 16mm 18mm; margin: 0 auto 10mm; box-shadow: 0 1px 3px rgb(15 23 42 / .12), 0 8px 24px rgb(15 23 42 / .06); position: relative; box-sizing: border-box; }
.er-cover { padding: 0; overflow: hidden; display: flex; flex-direction: column; height: 297mm; }
.er-table { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 4pt 0 10pt; }
.er-table th { background: ${T.navy}; color: #fff; font-weight: 600; text-align: left; padding: 5pt 6pt; vertical-align: bottom; }
.er-table td { padding: 4pt 6pt; border-bottom: 1px solid ${T.line}; vertical-align: top; }
.er-table tbody tr:nth-child(even) td { background: #F8FAFC; }
.er-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.er-table tr.er-total td { font-weight: 700; background: ${T.soft}; border-top: 1.5px solid ${T.navy}; }
.er-keep { break-inside: avoid; }
.er-running { position: absolute; top: 7mm; left: 16mm; right: 16mm; display: flex; justify-content: space-between; align-items: center; font-size: 7.5pt; color: ${T.muted}; }
@media print {
  .er-sheet { box-shadow: none; margin: 0; width: auto; min-height: 0; padding: 0; break-before: page; }
  /* Only the cover (the document's first sheet) starts without a page break; sections are wrapped in their own div. */
  .er-doc > .er-sheet:first-of-type { break-before: auto; }
  .er-cover { height: 266mm; margin: 0; border-radius: 6pt; }
  .er-running { display: none; }
  .er-table thead { display: table-header-group; }
  .er-table tr { break-inside: avoid; }
  .er-doc h2, .er-doc h3 { break-after: avoid; }
}
`;

/** A4 page setup for printing: running footer + page number (none on the cover). */
export function examReportPrintCss(title: string) {
  const footer = `Passerelles numériques Cambodia · ${title}`.replace(/["\\]/g, "");
  return `
    @page {
      size: A4;
      margin: 14mm 14mm 16mm;
      @bottom-left { content: "${footer}"; font: 7.5pt system-ui, sans-serif; color: #64748b; }
      @bottom-right { content: counter(page); font: 700 8pt system-ui, sans-serif; color: #00427A; }
    }
    @page :first { @bottom-left { content: none; } @bottom-right { content: none; } }
    @media print {
      html, body { background: #fff !important; }
      .er-doc, .er-doc * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
    }
  `;
}

export function ExamReportDocument({ m }: { m: ExamReportModel }) {
  const sections = reportSections(m);
  const render = (key: string, n: string, customId?: string): ReactNode => {
    switch (key) {
      case "intro":
        return <Introduction m={m} n={n} />;
      case "glance":
        return <Glance m={m} n={n} />;
      case "rules":
        return <Rules m={m} n={n} />;
      case "subjects":
        return <Subjects m={m} n={n} />;
      case "distribution":
        return <Distribution m={m} n={n} />;
      case "gender":
        return <Gender m={m} n={n} />;
      case "centers":
        return <Centers m={m} n={n} />;
      case "provinces":
        return <Provinces m={m} n={n} />;
      case "top":
        return <Top m={m} n={n} />;
      case "recommendations":
        return <Recommendations m={m} n={n} />;
      case "conclusion":
        return <Conclusion m={m} n={n} />;
      default: {
        const c = m.content.custom?.find((x) => x.id === customId);
        if (!c) return null;
        const title = c.title.trim() || "Untitled section";
        return (
          <Sheet>
            <Head n={n} title={title} />
            <Paras text={c.text} />
            <Photos photos={c.photos} />
          </Sheet>
        );
      }
    }
  };

  return (
    <div className="er-doc">
      <style>{REPORT_CSS}</style>
      <Cover m={m} />
      <Contents m={m} sections={sections.map((s, i) => ({ n: sectionNumber(i), title: s.title }))} />
      {sections.map((s, i) => (
        <div key={s.key}>{render(s.key, sectionNumber(i), s.customId)}</div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------
// Shared with the Information Sessions Report (components/is-report).
export function Sheet({ children, className = "", running = "Entrance Examination Report" }: { children: ReactNode; className?: string; running?: string }) {
  return (
    <section className={`er-sheet ${className}`}>
      {className !== "er-cover" && (
        <div className="er-running" aria-hidden>
          <img src="/brand/pn-logo.png" alt="" style={{ height: "6mm", width: "auto" }} />
          <span>{running}</span>
        </div>
      )}
      {children}
    </section>
  );
}

export function Head({ n, title, lead, kicker = "Written exam" }: { n: string; title: string; lead?: string; kicker?: string }) {
  return (
    <header style={{ marginBottom: "12pt" }}>
      <div style={{ fontSize: "8.5pt", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: T.orange }}>{n} · {kicker}</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "10pt", borderBottom: `2.5pt solid ${T.navy}`, paddingBottom: "5pt", marginTop: "2pt" }}>
        <h2 style={{ margin: 0, fontSize: "21pt", lineHeight: 1.15, fontWeight: 800, color: T.navy, letterSpacing: "-0.01em" }}>{title}</h2>
      </div>
      <div style={{ height: "2pt", width: "60mm", background: T.cyan }} />
      {lead && <p style={{ marginTop: "8pt", fontStyle: "italic", color: T.muted, textAlign: "left" }}>{lead}</p>}
    </header>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 style={{ margin: "12pt 0 5pt", fontSize: "12pt", fontWeight: 700, color: T.navy }}>{children}</h3>;
}

export function Paras({ text }: { text?: string }) {
  return (
    <>
      {paragraphs(text).map((p, i) => (
        <p key={i} style={{ whiteSpace: "pre-line" }}>
          {p}
        </p>
      ))}
    </>
  );
}

export function Note({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="er-keep" style={{ borderLeft: `3pt solid ${T.orange}`, background: `${T.orange}14`, padding: "7pt 10pt", margin: "8pt 0 10pt", borderRadius: "0 4pt 4pt 0" }}>
      <div style={{ fontWeight: 700, color: T.orange, fontSize: "9.5pt", marginBottom: "3pt", textTransform: "uppercase", letterSpacing: "0.04em" }}>{title}</div>
      <Paras text={text} />
    </div>
  );
}

/** Plain-language explanation: a title, an optional lead sentence and bullet points. */
export function Explain({ title, items, lead, tone = "info" }: { title: string; items: string[]; lead?: string; tone?: "info" | "muted" | "navy" }) {
  if (!items.length && !lead) return null;
  const color = tone === "muted" ? T.muted : tone === "navy" ? T.navy : T.cyan;
  const bg = tone === "muted" ? "#F8FAFC" : tone === "navy" ? T.soft : "#EEF7FD";
  return (
    <div className="er-keep" style={{ borderLeft: `3pt solid ${color}`, background: bg, padding: "7pt 10pt", margin: "8pt 0 10pt", borderRadius: "0 4pt 4pt 0" }}>
      <div style={{ fontWeight: 700, color, fontSize: "8.5pt", marginBottom: "3pt", textTransform: "uppercase", letterSpacing: "0.08em" }}>{title}</div>
      {lead && <p style={{ margin: "0 0 4pt", fontWeight: 600, textAlign: "left" }}>{lead}</p>}
      {items.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: "13pt", fontSize: tone === "muted" ? "9pt" : "9.5pt" }}>
          {items.map((x) => (
            <li key={x} style={{ margin: "0 0 2.5pt" }}>
              {x}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Tiles({ items }: { items: { value: string; label: string; tone?: "navy" | "accent" | "red" }[] }) {
  return (
    <div className="er-keep" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, 1fr)`, gap: "6pt", margin: "6pt 0 12pt" }}>
      {items.map((it, i) => {
        const accent = it.tone === "accent";
        const color = it.tone === "red" ? T.red : accent ? "#fff" : T.navy;
        return (
          <div key={i} style={{ background: accent ? T.navy : T.soft, borderRadius: "5pt", padding: "8pt 10pt", borderTop: `3pt solid ${accent ? T.orange : it.tone === "red" ? T.red : T.cyan}` }}>
            <div style={{ fontSize: "19pt", fontWeight: 800, lineHeight: 1.1, color }}>{it.value}</div>
            <div style={{ fontSize: "8.5pt", color: accent ? "#fff" : T.muted, opacity: accent ? 0.9 : 1, marginTop: "2pt", lineHeight: 1.3 }}>{it.label}</div>
          </div>
        );
      })}
    </div>
  );
}

export function GenderBar({ c, label }: { c: Count; label: string }) {
  if (!c.total) return null;
  const f = pct(c.female, c.total);
  const mm = pct(c.male, c.total);
  return (
    <div className="er-keep" style={{ margin: "4pt 0 8pt" }}>
      <div style={{ fontSize: "9pt", color: T.muted, marginBottom: "3pt" }}>{label}</div>
      <div style={{ display: "flex", height: "14pt", borderRadius: "3pt", overflow: "hidden", fontSize: "8pt", color: "#fff", fontWeight: 700, background: T.line }}>
        <div style={{ width: `${f}%`, background: T.orange, display: "flex", alignItems: "center", paddingLeft: "5pt", whiteSpace: "nowrap" }}>{f >= 14 ? `Female ${f}%` : ""}</div>
        <div style={{ width: `${mm}%`, background: T.navy, display: "flex", alignItems: "center", paddingLeft: "5pt", whiteSpace: "nowrap" }}>{mm >= 14 ? `Male ${mm}%` : ""}</div>
      </div>
      <div style={{ fontSize: "8.5pt", color: T.muted, marginTop: "2pt" }}>
        {fmt(c.female)} female · {fmt(c.male)} male{c.other ? ` · ${fmt(c.other)} other / not recorded` : ""} · {fmt(c.total)} in total
      </div>
    </div>
  );
}

export function Bars({ items, total, color = T.cyan, suffix = "" }: { items: { label: string; value: number }[]; total?: number; color?: string; suffix?: string }) {
  const shown = items.filter((b) => b.value > 0);
  if (!shown.length) return <Empty />;
  const max = Math.max(...shown.map((b) => b.value));
  return (
    <div className="er-keep" style={{ display: "grid", gap: "4pt", margin: "4pt 0 10pt" }}>
      {shown.map((b) => (
        <div key={b.label} style={{ display: "grid", gridTemplateColumns: "44% 1fr", alignItems: "center", gap: "6pt", fontSize: "9pt" }}>
          <span>{b.label}</span>
          <span style={{ display: "flex", alignItems: "center", gap: "5pt" }}>
            <span style={{ height: "10pt", width: `${(b.value / max) * 78}%`, minWidth: "2pt", background: color, borderRadius: "2pt" }} />
            <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
              {fmt(b.value)}
              {suffix}
              {total ? <span style={{ fontWeight: 400, color: T.muted }}> ({pct(b.value, total)}%)</span> : null}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function Empty({ text = "No exam results recorded for this cycle yet." }: { text?: string }) {
  return <p style={{ color: T.muted, fontStyle: "italic" }}>{text}</p>;
}

export function Photos({ photos, height }: { photos?: ReportPhoto[]; height?: string }) {
  const list = (photos ?? []).filter((p) => p.path);
  if (!list.length) return null;
  const cols = list.length === 1 ? 1 : 2;
  const h = height ?? (list.length === 1 ? "80mm" : "52mm");
  return (
    <div className="er-keep" style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: "8pt", margin: "8pt 0 12pt" }}>
      {list.map((p) => (
        <figure key={p.path} style={{ margin: 0 }}>
          <img src={reportPhotoUrl(p.path, 768)} alt={p.caption ?? ""} style={{ width: "100%", height: h, objectFit: "cover", borderRadius: "5pt", display: "block" }} />
          {p.caption?.trim() && (
            <figcaption style={{ fontSize: "8.5pt", color: T.muted, textAlign: "center", marginTop: "3pt", fontStyle: "italic" }}>{p.caption}</figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}

const statCell = (s: Stat | null, k: keyof Stat) => (s ? fmt(s[k]) : "—");

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------
function Cover({ m }: { m: ExamReportModel }) {
  const photo = m.content.photos?.cover?.[0];
  const when = describeDates(m.dates);
  return (
    <Sheet className="er-cover">
      <div style={{ background: T.navy, color: "#fff", padding: "14mm 16mm 12mm", position: "relative", overflow: "hidden" }}>
        <img src="/brand/pn-mark.png" alt="" style={{ position: "absolute", right: "-18mm", top: "-10mm", width: "90mm", opacity: 0.08 }} />
        <img src="/brand/pn-logo-white.png" alt="Passerelles numériques" style={{ height: "17mm", width: "auto", display: "block", position: "relative" }} />
        <div style={{ position: "relative", marginTop: "18mm" }}>
          <div style={{ fontSize: "10pt", letterSpacing: "0.3em", textTransform: "uppercase", opacity: 0.85 }}>{m.cycleName}</div>
          <h1 style={{ margin: "6pt 0 0", fontSize: "36pt", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.02em" }}>{m.title}</h1>
          <div style={{ height: "4pt", width: "24mm", background: T.orange, borderRadius: "2pt", margin: "10pt 0" }} />
          <div style={{ fontSize: "14pt", fontWeight: 500, color: "#D6E4F0" }}>{m.subtitle}</div>
        </div>
      </div>
      <div style={{ height: "5pt", background: T.orange }} />
      <div style={{ flex: 1, position: "relative", background: T.soft, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 0 }}>
        {photo ? (
          <img src={reportPhotoUrl(photo.path, 768)} alt={photo.caption ?? ""} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <img src="/brand/pn-mark.png" alt="" style={{ width: "60mm", opacity: 0.12 }} />
        )}
      </div>
      <div style={{ padding: "8mm 16mm 10mm", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8mm", fontSize: "9pt", borderTop: `1px solid ${T.line}` }}>
        <CoverFact label="Exam date" value={when ?? "—"} />
        <CoverFact label="Prepared by" value={m.preparedBy} />
        <CoverFact label="Report date" value={m.generatedOn} />
      </div>
    </Sheet>
  );
}

export function CoverFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: "7.5pt", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: T.orange }}>{label}</div>
      <div style={{ color: T.navy, fontWeight: 600, marginTop: "2pt" }}>{value}</div>
    </div>
  );
}

function Contents({ m, sections }: { m: ExamReportModel; sections: { n: string; title: string }[] }) {
  return (
    <Sheet>
      <h2 style={{ margin: "6mm 0 4pt", fontSize: "21pt", fontWeight: 800, color: T.navy }}>Contents</h2>
      <div style={{ height: "2.5pt", width: "24mm", background: T.orange, marginBottom: "12pt" }} />
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {sections.map((s) => (
          <li key={s.n} style={{ display: "flex", gap: "12pt", alignItems: "baseline", padding: "6pt 0", borderBottom: `1px dotted ${T.line}`, fontSize: "11.5pt" }}>
            <span style={{ color: T.orange, fontWeight: 800, width: "22pt" }}>{s.n}</span>
            <span style={{ color: T.navy, fontWeight: 600 }}>{s.title}</span>
          </li>
        ))}
      </ol>
      <div style={{ marginTop: "14mm" }}>
        <Explain title="Key results" lead={summarySentence(m)} items={keyFindings(m)} tone="navy" />
      </div>
    </Sheet>
  );
}

function Introduction({ m, n }: { m: ExamReportModel; n: string }) {
  const t = m.content.texts ?? {};
  return (
    <Sheet>
      <Head n={n} title="Introduction" lead="Assessing readiness for intensive IT training" />
      {t.intro?.trim() ? <Paras text={t.intro} /> : <p>{summarySentence(m)}</p>}
      {t.method?.trim() && (
        <>
          <H3>How the exam was organised</H3>
          <Paras text={t.method} />
        </>
      )}
      <Photos photos={m.content.photos?.intro} />
      {m.papers.length > 0 && (
        <>
          <H3>Exam papers</H3>
          <table className="er-table er-keep">
            <thead>
              <tr>
                <th>Paper</th>
                <th>Subjects (max points)</th>
                <th className="num">Questions</th>
                <th className="num">Max points</th>
                <th className="num">Candidates</th>
              </tr>
            </thead>
            <tbody>
              {m.papers.map((p) => (
                <tr key={p.name}>
                  <td style={{ fontWeight: 600 }}>{p.name}</td>
                  <td>{p.subjects.length ? p.subjects.join(", ") : "—"}</td>
                  <td className="num">
                    {fmt(p.questions)}
                    {p.cancelled ? <span style={{ color: T.muted }}> ({p.cancelled} cancelled)</span> : null}
                  </td>
                  <td className="num">{fmt(p.max)}</td>
                  <td className="num">{fmt(p.sat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Sheet>
  );
}

function Glance({ m, n }: { m: ExamReportModel; n: string }) {
  if (!m.registered.total) {
    return (
      <Sheet>
        <Head n={n} title="The exam at a glance" />
        <Empty text="No candidates registered for this cycle yet." />
      </Sheet>
    );
  }
  return (
    <Sheet>
      <Head n={n} title="The exam at a glance" lead="Who registered, who sat the exam and how many passed." />
      <Tiles
        items={[
          { value: fmt(m.registered.total), label: "Registered candidates" },
          { value: fmt(m.sat.total), label: `Sat the exam (${m.attendanceRate ?? 0}% attendance)` },
          ...(m.passRate !== null
            ? [
                { value: fmt(m.passed.total), label: `Passed (${m.passRate}% of those who sat)`, tone: "accent" as const },
                { value: fmt(m.failed.total), label: "Did not meet the pass rules", tone: "red" as const },
              ]
            : [{ value: fmt(m.absent), label: "Absent" }]),
        ]}
      />
      <table className="er-table er-keep">
        <thead>
          <tr>
            <th>Candidates</th>
            <th className="num">Female</th>
            <th className="num">Male</th>
            <th className="num">Other / not recorded</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Registered", m.registered],
              ["Sat the exam", m.sat],
              ...(m.passRate !== null ? ([["Passed", m.passed], ["Did not pass", m.failed]] as const) : []),
            ] as const
          ).map(([label, c]) => (
            <tr key={label}>
              <td style={{ fontWeight: 600 }}>{label}</td>
              <td className="num">{fmt(c.female)}</td>
              <td className="num">{fmt(c.male)}</td>
              <td className="num">{fmt(c.other)}</td>
              <td className="num" style={{ fontWeight: 700 }}>
                {fmt(c.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul style={{ margin: "4pt 0 10pt", paddingLeft: "14pt", fontSize: "9.5pt" }}>
        <li>
          <b>{fmt(m.absent)}</b> registered candidate{m.absent === 1 ? "" : "s"} did not sit any paper.
        </li>
        {m.partial > 0 && (
          <li>
            <b>{fmt(m.partial)}</b> sat only part of the exam; a missing paper counts as not passed.
          </li>
        )}
        {m.excluded > 0 && (
          <li>
            <b>{fmt(m.excluded)}</b> were excluded (e.g. cheating, duplicates) and are left out of the pass/fail figures.
          </li>
        )}
      </ul>
      <GenderBar c={m.sat} label="Candidates who sat the exam" />
      {m.passRate !== null && <GenderBar c={m.passed} label="Candidates who passed" />}
      <Note title="Comments" text={m.content.texts?.glance_comment ?? ""} />
    </Sheet>
  );
}

function Rules({ m, n }: { m: ExamReportModel; n: string }) {
  const sat = m.passed.total + m.failed.total;
  return (
    <Sheet>
      <Head
        n={n}
        title="Pass rules and failures"
        lead="Candidates had to reach the minimum in every rule; strength in one subject does not compensate for falling below the minimum in another."
      />
      <table className="er-table er-keep">
        <thead>
          <tr>
            <th>Pass rule</th>
            <th className="num">Met</th>
            <th className="num">Not met</th>
            <th className="num">% not met</th>
            <th className="num">Failed only this rule</th>
          </tr>
        </thead>
        <tbody>
          {m.rules.map((r) => (
            <tr key={r.label}>
              <td style={{ fontWeight: 600 }}>{r.label}</td>
              <td className="num">{fmt(r.passed)}</td>
              <td className="num" style={{ color: T.red, fontWeight: 700 }}>
                {fmt(r.failed)}
              </td>
              <td className="num">{pct(r.failed, sat)}%</td>
              <td className="num">{fmt(r.failedOnly)}</td>
            </tr>
          ))}
          <tr className="er-total">
            <td>Passed every rule</td>
            <td className="num">{fmt(m.passed.total)}</td>
            <td className="num">{fmt(m.failed.total)}</td>
            <td className="num">{pct(m.failed.total, sat)}%</td>
            <td />
          </tr>
        </tbody>
      </table>
      {m.partial > 0 && (
        <p style={{ color: T.muted, fontSize: "8.5pt" }}>
          &ldquo;Not met&rdquo; includes the {fmt(m.partial)} candidates who did not sit every paper: a rule on a paper they missed counts as not met. The Subject performance page only
          counts candidates who sat each paper.
        </p>
      )}
      <Explain title="In short" items={ruleFindings(m)} />
      <Explain title="How to read this table" items={RULES_HOW_TO_READ} tone="muted" />
      <H3>Why candidates did not pass</H3>
      <p style={{ color: T.muted, fontSize: "9.5pt" }}>Each candidate who did not pass appears once, under the combination of rules they missed.</p>
      <Bars items={m.failureMix} total={m.failed.total} color={T.red} />
      <Note title="Comments" text={m.content.texts?.rules_comment ?? ""} />
    </Sheet>
  );
}

function Subjects({ m, n }: { m: ExamReportModel; n: string }) {
  return (
    <Sheet>
      <Head n={n} title="Subject performance" lead="Assessment domains: points available, the minimum required and how candidates scored." />
      {!m.hasResults ? (
        <Empty />
      ) : (
        <table className="er-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th className="num">Max</th>
              <th className="num">Minimum</th>
              <th className="num">Average</th>
              <th className="num">Median</th>
              <th className="num">Lowest</th>
              <th className="num">Highest</th>
              <th className="num">Std dev</th>
              <th className="num">Below minimum</th>
            </tr>
          </thead>
          <tbody>
            {m.subjects.map((s) => (
              <tr key={s.key} style={s.isPaperTotal ? { fontStyle: "italic" } : undefined}>
                <td style={{ fontWeight: s.isPaperTotal ? 400 : 600 }}>
                  {s.name}
                  {!s.isPaperTotal && s.paper !== s.name && <div style={{ fontSize: "8pt", color: T.muted, fontWeight: 400 }}>{s.paper}</div>}
                </td>
                <td className="num">{fmt(s.max)}</td>
                <td className="num">{s.threshold === null ? "—" : fmt(s.threshold)}</td>
                <td className="num" style={{ fontWeight: 700, color: T.navy }}>
                  {statCell(s.stat, "mean")}
                  {s.stat && s.max > 0 ? <div style={{ fontSize: "7.5pt", color: T.muted, fontWeight: 400 }}>{pct(s.stat.mean, s.max)}%</div> : null}
                </td>
                <td className="num">{statCell(s.stat, "median")}</td>
                <td className="num">{statCell(s.stat, "min")}</td>
                <td className="num">{statCell(s.stat, "max")}</td>
                <td className="num">{statCell(s.stat, "sd")}</td>
                <td className="num">
                  {s.below === null || !s.stat ? (
                    "—"
                  ) : (
                    <>
                      <span style={{ color: T.red, fontWeight: 700 }}>{fmt(s.below)}</span>
                      <div style={{ fontSize: "7.5pt", color: T.muted }}>{pct(s.below, s.stat.n)}%</div>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p style={{ color: T.muted, fontSize: "8.5pt" }}>Figures cover candidates who sat each paper (excluded candidates left out).</p>
      {m.hasResults && <Explain title="In short" items={subjectFindings(m)} />}
      <Explain title="How to read this table" items={SUBJECTS_HOW_TO_READ} tone="muted" />
      {m.hasResults && (
        <>
          <H3>Average score as a share of the maximum</H3>
          <Bars
            items={m.subjects.filter((s) => !s.isPaperTotal && s.stat).map((s) => ({ label: s.name, value: pct(s.stat!.mean, s.max) }))}
            color={T.navy}
            suffix="%"
          />
        </>
      )}
      <Note title="Analysis" text={m.content.texts?.subjects_comment ?? ""} />
    </Sheet>
  );
}

function Histogram({ s }: { s: SubjectRow }) {
  const peak = Math.max(1, ...s.bands);
  // Where the minimum falls, as a fraction of the maximum (0–1), when it sits inside the chart.
  const minFrac = s.threshold !== null && s.max > 0 && s.threshold > 0 && s.threshold < s.max ? s.threshold / s.max : null;
  const minBand = minFrac === null ? 0 : Math.floor(minFrac * 10);
  const finding = distributionFinding(s);
  return (
    <div className="er-keep" style={{ border: `1px solid ${T.line}`, borderRadius: "5pt", padding: "8pt 10pt", marginBottom: "8pt" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2pt" }}>
        <div style={{ fontWeight: 700, color: T.navy }}>{s.name}</div>
        <div style={{ fontSize: "8.5pt", color: T.muted }}>
          {s.stat ? `${fmt(s.stat.n)} candidates · average ${fmt(s.stat.mean)} / ${fmt(s.max)} pts` : "No scores"}
          {s.threshold !== null ? ` · minimum ${fmt(s.threshold)} pts` : ""}
        </div>
      </div>
      <div style={{ fontSize: "7pt", color: T.muted, marginBottom: "2pt" }}>Number of candidates</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: "3pt", alignItems: "end", height: "28mm", position: "relative" }}>
        {s.bands.map((v, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", height: "100%" }}>
            <span style={{ fontSize: "7pt", fontWeight: 700, color: T.ink, marginBottom: "1pt" }}>{v || ""}</span>
            <div style={{ width: "100%", height: `${(v / peak) * 82}%`, minHeight: v ? "1.5pt" : 0, background: bandBelowMinimum(s, i) ? "#FCA5A5" : T.cyan, borderRadius: "2pt 2pt 0 0" }} />
          </div>
        ))}
        {minFrac !== null && (
          <div
            aria-hidden
            style={{ position: "absolute", top: 0, bottom: 0, left: `calc((100% - 27pt) * ${minFrac} + ${3 * minBand}pt)`, borderLeft: `1.2pt dashed ${T.red}` }}
          >
            <span style={{ position: "absolute", top: 0, left: "3pt", whiteSpace: "nowrap", fontSize: "7pt", fontWeight: 700, color: T.red }}>
              Minimum {fmt(s.threshold!)} pts
            </span>
          </div>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: "3pt", borderTop: `1px solid ${T.muted}`, paddingTop: "2pt" }}>
        {s.bands.map((_, i) => (
          <span key={i} style={{ fontSize: "6.5pt", color: T.muted, textAlign: "center", lineHeight: 1.25 }}>
            {bandPctLabel(i)}
            <br />
            <span style={{ fontSize: "6pt" }}>{bandPointsLabel(s, i)}</span>
          </span>
        ))}
      </div>
      <div style={{ fontSize: "7pt", color: T.muted, textAlign: "center", marginTop: "2pt" }}>Score band: share of the maximum, with the same range in points underneath</div>
      {finding && <p style={{ margin: "6pt 0 0", fontSize: "8.5pt", color: T.ink, textAlign: "left" }}>{finding}</p>}
    </div>
  );
}

function HistogramLegend({ withMinimum }: { withMinimum: boolean }) {
  const swatch = (bg: string) => <span style={{ display: "inline-block", width: "8pt", height: "8pt", background: bg, borderRadius: "1.5pt", verticalAlign: "-1pt", marginRight: "3pt" }} />;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "12pt", fontSize: "8pt", color: T.muted, margin: "0 0 8pt" }}>
      <span>
        {swatch(T.cyan)}
        {withMinimum ? "Band reaches the minimum (fully or partly)" : "Candidates in the band"}
      </span>
      {withMinimum && (
        <>
          <span>
            {swatch("#FCA5A5")}
            Band entirely below the minimum
          </span>
          <span>
            <span style={{ display: "inline-block", width: "12pt", borderTop: `1.2pt dashed ${T.red}`, verticalAlign: "3pt", marginRight: "3pt" }} />
            Minimum score to pass
          </span>
        </>
      )}
    </div>
  );
}

function Distribution({ m, n }: { m: ExamReportModel; n: string }) {
  const rows = m.subjects.filter((s) => s.stat);
  return (
    <Sheet>
      <Head n={n} title="Score distribution" lead={DISTRIBUTION_LEAD} />
      {rows.length ? (
        <>
          <Explain title="How to read these charts" items={DISTRIBUTION_HOW_TO_READ} tone="muted" />
          <HistogramLegend withMinimum={rows.some((s) => s.threshold !== null)} />
          {rows.map((s) => (
            <Histogram key={s.key} s={s} />
          ))}
        </>
      ) : (
        <Empty />
      )}
    </Sheet>
  );
}

function Gender({ m, n }: { m: ExamReportModel; n: string }) {
  const rate = (p: number, f: number) => (p + f > 0 ? `${pct(p, p + f)}%` : "—");
  const failedOf = (g: "female" | "male") => m.failed[g];
  return (
    <Sheet>
      <Head n={n} title="Results by gender" lead="Average score per subject and pass rate for female and male candidates." />
      {!m.hasResults ? (
        <Empty />
      ) : (
        <>
          {m.passRate !== null && (
            <Tiles
              items={[
                { value: rate(m.passed.female, failedOf("female")), label: `Female pass rate (${fmt(m.passed.female)} passed)` },
                { value: rate(m.passed.male, failedOf("male")), label: `Male pass rate (${fmt(m.passed.male)} passed)` },
                { value: `${m.passRate}%`, label: "Overall pass rate", tone: "accent" },
              ]}
            />
          )}
          <table className="er-table er-keep">
            <thead>
              <tr>
                <th>Subject</th>
                <th className="num">Max</th>
                <th className="num">Female average</th>
                <th className="num">Male average</th>
                <th className="num">Difference</th>
              </tr>
            </thead>
            <tbody>
              {m.subjects.map((s) => {
                const f = s.byGender.female?.mean;
                const ma = s.byGender.male?.mean;
                const diff = f != null && ma != null ? Math.round((f - ma) * 100) / 100 : null;
                return (
                  <tr key={s.key} style={s.isPaperTotal ? { fontStyle: "italic" } : undefined}>
                    <td style={{ fontWeight: s.isPaperTotal ? 400 : 600 }}>{s.name}</td>
                    <td className="num">{fmt(s.max)}</td>
                    <td className="num">{f != null ? fmt(f) : "—"}</td>
                    <td className="num">{ma != null ? fmt(ma) : "—"}</td>
                    <td className="num" style={{ color: diff === null || diff === 0 ? T.muted : diff > 0 ? T.orange : T.navy }}>
                      {diff === null ? "—" : diff > 0 ? `+${fmt(diff)} female` : diff < 0 ? `+${fmt(-diff)} male` : "equal"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </Sheet>
  );
}

function PlaceTable({ m, rows, label, withProvince }: { m: ExamReportModel; rows: PlaceRow[]; label: string; withProvince?: boolean }) {
  if (!rows.length) return <Empty />;
  const score = (v: number | null) => (v === null ? "—" : `${fmt(v)}%`);
  const cells = (r: PlaceRow) => (
    <>
      <td className="num">{fmt(r.sat)}</td>
      <td className="num">{fmt(r.passed)}</td>
      <td className="num">{r.sat ? `${pct(r.passed, r.sat)}%` : "—"}</td>
      <td className="num">{score(r.avg)}</td>
      <td className="num">{score(r.min)}</td>
      <td className="num">{score(r.max)}</td>
      {r.rulePassed.map((v, i) => (
        <td key={i} className="num">
          {fmt(v)}
          {r.sat > 0 && <div style={{ fontSize: "7pt", color: T.muted, fontWeight: 400 }}>{pct(v, r.sat)}%</div>}
        </td>
      ))}
    </>
  );
  return (
    <table className="er-table" style={{ fontSize: "8.5pt" }}>
      <thead>
        <tr>
          <th>{label}</th>
          <th className="num">Candidates</th>
          <th className="num">Passed</th>
          <th className="num">Pass rate</th>
          <th className="num">Average</th>
          <th className="num">Lowest</th>
          <th className="num">Highest</th>
          {m.placeRules.map((r) => (
            <th key={r} className="num">
              Met {r}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.name}-${r.province ?? ""}`}>
            <td style={{ fontWeight: 600 }}>
              {r.name}
              {withProvince && r.province && <div style={{ fontSize: "7pt", color: T.muted, fontWeight: 400 }}>{r.province}</div>}
            </td>
            {cells(r)}
          </tr>
        ))}
        <tr className="er-total">
          <td>Total</td>
          {cells(m.placeTotal)}
        </tr>
      </tbody>
    </table>
  );
}

const PLACE_LEAD = (m: ExamReportModel) => `Scores are the total of all papers, as a share of the maximum (${fmt(m.totalMax)} points).`;

function Centers({ m, n }: { m: ExamReportModel; n: string }) {
  return (
    <Sheet>
      <Head n={n} title="Results by exam center" lead={`Where candidates sat the exam. ${PLACE_LEAD(m)}`} />
      <PlaceTable m={m} rows={m.centers} label="Exam center" withProvince />
      <Explain title="How to read this table" items={placeHowToRead(m)} tone="muted" />
      <Note title="Comments" text={m.content.texts?.centers_comment ?? ""} />
    </Sheet>
  );
}

function Provinces({ m, n }: { m: ExamReportModel; n: string }) {
  return (
    <Sheet>
      <Head n={n} title="Results by province" lead={`Where candidates come from. ${PLACE_LEAD(m)}`} />
      <PlaceTable m={m} rows={m.provinces} label="Province" />
      <Explain title="How to read this table" items={placeHowToRead(m)} tone="muted" />
      <Note title="Comments" text={m.content.texts?.provinces_comment ?? ""} />
    </Sheet>
  );
}

function Top({ m, n }: { m: ExamReportModel; n: string }) {
  const papers = m.top[0]?.scores.map((s) => s.paper) ?? [];
  return (
    <Sheet>
      <Head n={n} title="Top scorers" lead={`The ${m.top.length} highest overall scores (all papers together).`} />
      <table className="er-table">
        <thead>
          <tr>
            <th className="num">#</th>
            <th>Name</th>
            <th>Exam no.</th>
            <th>Province</th>
            {papers.map((p) => (
              <th key={p} className="num">
                {p}
              </th>
            ))}
            <th className="num">Overall</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {m.top.map((r) => (
            <tr key={r.examNumber}>
              <td className="num">{r.rank}</td>
              <td style={{ fontWeight: 600 }}>{r.name}</td>
              <td>{r.examNumber}</td>
              <td>{r.province ?? "—"}</td>
              {r.scores.map((s) => (
                <td key={s.paper} className="num">
                  {fmt(s.score)} / {fmt(s.max)}
                </td>
              ))}
              <td className="num" style={{ fontWeight: 700, color: T.navy }}>
                {fmt(r.pct)}%
              </td>
              <td style={{ color: r.passed ? T.green : T.red, fontWeight: 600 }}>{r.passed ? "Passed" : "Not passed"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

function Recommendations({ m, n }: { m: ExamReportModel; n: string }) {
  return (
    <Sheet>
      <Head n={n} title="Recommendations" />
      <NumberedList items={lines(m.content.texts?.recommendations)} />
    </Sheet>
  );
}

/** Numbered recommendation cards. Shared with the Information Sessions Report. */
export function NumberedList({ items }: { items: string[] }) {
  return (
    <ol style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "grid", gap: "6pt" }}>
      {items.map((l, i) => (
          <li key={i} className="er-keep" style={{ display: "flex", gap: "10pt", alignItems: "flex-start", background: T.soft, borderRadius: "5pt", padding: "7pt 10pt" }}>
            <span style={{ flexShrink: 0, width: "18pt", height: "18pt", borderRadius: "50%", background: T.orange, color: "#fff", fontWeight: 800, fontSize: "9pt", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {i + 1}
            </span>
            <span style={{ paddingTop: "1pt" }}>{l}</span>
          </li>
        ))}
    </ol>
  );
}

function Conclusion({ m, n }: { m: ExamReportModel; n: string }) {
  return (
    <Sheet>
      <Head n={n} title="Conclusion" />
      <Paras text={m.content.texts?.conclusion} />
      <Photos photos={m.content.photos?.conclusion} />
    </Sheet>
  );
}
