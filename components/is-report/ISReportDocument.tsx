/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { Bars, CoverFact, Empty, GenderBar, H3, Head as ExamHead, Note, NumberedList, Paras, Photos, REPORT_CSS, Sheet as ExamSheet, T, Tiles } from "@/components/exam-report/ExamReportDocument";
import { describeDates, fmt, isReportSections, lines, pct, shortDate, summarySentence, TOP_SCHOOLS, type Bar, type GroupRow, type ISReportModel, type ISSection } from "@/features/is-report/model";
import { reportPhotoUrl } from "@/services/annualReportService";

/**
 * The Information Sessions Report as A4 pages: the print view
 * (/report/info-sessions/[cycleId]) whose "Save as PDF" gives the PDF.
 * Same look as the Exam Report (shared building blocks).
 */
const RUNNING = "Information Sessions Report";
const Sheet = ({ children, className }: { children: ReactNode; className?: string }) => (
  <ExamSheet className={className} running={RUNNING}>
    {children}
  </ExamSheet>
);
const Head = (props: { n: string; title: string; lead?: string }) => <ExamHead {...props} kicker="Information sessions" />;

export function ISReportDocument({ m }: { m: ISReportModel }) {
  const sections = isReportSections(m);
  const texts = m.content.texts ?? {};
  const render = (s: ISSection) => {
    switch (s.key) {
      case "intro":
        return <Introduction m={m} n={s.n} />;
      case "summary":
        return <Summary m={m} n={s.n} />;
      case "sessions":
        return <Sessions m={m} n={s.n} />;
      case "registrants":
        return <Registrants m={m} n={s.n} />;
      case "schools":
        return <Schools m={m} n={s.n} />;
      case "recommendations":
        return (
          <Sheet>
            <Head n={s.n} title="Recommendations" />
            <NumberedList items={lines(texts.recommendations)} />
          </Sheet>
        );
      case "conclusion":
        return (
          <Sheet>
            <Head n={s.n} title="Conclusion" />
            <Paras text={texts.conclusion} />
            <Photos photos={m.content.photos?.conclusion} />
          </Sheet>
        );
      default: {
        const c = m.content.custom?.find((x) => x.id === s.customId);
        if (!c) return null;
        return (
          <Sheet>
            <Head n={s.n} title={s.title} />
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
      <Contents m={m} sections={sections} />
      {sections.map((s) => (
        <div key={s.key}>{render(s)}</div>
      ))}
    </div>
  );
}

function Introduction({ m, n }: { m: ISReportModel; n: string }) {
  const t = m.content.texts ?? {};
  return (
    <Sheet>
      <Head n={n} title="Introduction" lead="Career guidance and information sessions" />
      {t.intro?.trim() ? <Paras text={t.intro} /> : <p>{summarySentence(m)}</p>}
      {t.method?.trim() && (
        <>
          <H3>How the sessions were organised</H3>
          <Paras text={t.method} />
        </>
      )}
      <Photos photos={m.content.photos?.intro} />
    </Sheet>
  );
}

const NONE = "No registrations recorded for this cycle yet.";

function BarsOrEmpty({ items, total, color }: { items: Bar[]; total?: number; color?: string }) {
  return items.some((b) => b.value > 0) ? <Bars items={items} total={total} color={color} /> : <Empty text={NONE} />;
}

function Cover({ m }: { m: ISReportModel }) {
  const photo = m.content.photos?.cover?.[0];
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
      {photo && (
        <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
          <img src={reportPhotoUrl(photo.path, 768)} alt={photo.caption ?? ""} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      )}
      <div
        style={
          photo
            ? { background: T.soft, display: "flex", justifyContent: "center", padding: "7mm 0" }
            : { flex: 1, background: T.soft, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "10mm", minHeight: 0 }
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 44mm)", gap: "6mm", textAlign: "center" }}>
          {[
            { v: fmt(m.totals.sessions), l: "sessions" },
            { v: fmt(m.totals.registrations.total), l: "students registered" },
            { v: `${pct(m.totals.registrations.female, m.totals.registrations.total)}%`, l: "girls" },
          ].map((x) => (
            <div key={x.l}>
              <div style={{ fontSize: "30pt", fontWeight: 800, color: T.navy, lineHeight: 1 }}>{x.v}</div>
              <div style={{ fontSize: "9.5pt", color: T.muted, marginTop: "4pt", textTransform: "uppercase", letterSpacing: "0.1em" }}>{x.l}</div>
            </div>
          ))}
        </div>
        {!photo && <img src="/brand/pn-mark.png" alt="" style={{ width: "40mm", opacity: 0.12 }} />}
      </div>
      <div style={{ padding: "8mm 16mm 10mm", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8mm", fontSize: "9pt", borderTop: `1px solid ${T.line}` }}>
        <CoverFact label="Session dates" value={describeDates(m.dates) ?? "—"} />
        <CoverFact label="Prepared by" value={m.preparedBy} />
        <CoverFact label="Report date" value={m.generatedOn} />
      </div>
    </Sheet>
  );
}

function Contents({ m, sections }: { m: ISReportModel; sections: ISSection[] }) {
  return (
    <Sheet>
      <h2 style={{ margin: "6mm 0 4pt", fontSize: "21pt", fontWeight: 800, color: T.navy }}>Contents</h2>
      <div style={{ height: "2.5pt", width: "24mm", background: T.orange, marginBottom: "12pt" }} />
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {sections.map((s) => (
          <li key={s.key} style={{ display: "flex", gap: "12pt", alignItems: "baseline", padding: "6pt 0", borderBottom: `1px dotted ${T.line}`, fontSize: "11.5pt" }}>
            <span style={{ color: T.orange, fontWeight: 800, width: "22pt" }}>{s.n}</span>
            <span style={{ color: T.navy, fontWeight: 600 }}>{s.title}</span>
          </li>
        ))}
      </ol>
      <div className="er-keep" style={{ marginTop: "14mm", background: T.soft, borderRadius: "6pt", padding: "10pt 12pt", borderLeft: `4pt solid ${T.navy}` }}>
        <div style={{ fontSize: "8.5pt", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: T.orange, marginBottom: "4pt" }}>Key results</div>
        <p style={{ margin: 0, fontWeight: 500 }}>{summarySentence(m)}</p>
      </div>
    </Sheet>
  );
}

function Summary({ m, n }: { m: ISReportModel; n: string }) {
  const t = m.totals;
  const r = t.registrations;
  return (
    <Sheet>
      <Head n={n} title="Summary" lead="Reaching students before the entrance exam" />
      <Tiles
        items={[
          { value: fmt(t.sessions), label: "Information sessions", tone: "accent" },
          { value: fmt(t.provinces), label: "Provinces visited" },
          { value: fmt(r.total), label: "Students registered" },
          { value: fmt(t.perSession), label: "Registrations per session" },
        ]}
      />
      <Tiles
        items={[
          { value: `${pct(r.female, r.total)}%`, label: `Girls (${fmt(r.female)})` },
          { value: fmt(t.ngo), label: `Through a partner NGO${t.ngoAnswered ? ` (${pct(t.ngo, t.ngoAnswered)}% of those asked)` : ""}` },
          { value: fmt(t.added), label: `Added to exam candidates (${pct(t.added, r.total)}%)`, tone: "accent" },
          { value: fmt(r.total - t.added), label: "Still to add" },
        ]}
      />
      <H3>Girls and boys</H3>
      {r.total ? <GenderBar c={r} label="All registrations" /> : <Empty text={NONE} />}
      <H3>Who gave the sessions</H3>
      <GroupTable rows={m.byPresenter} label="Presenter" />
      <H3>By province of the session</H3>
      <GroupTable rows={m.bySessionProvince} label="Province" />
      <Note title="Comments" text={m.content.texts?.summary_comment ?? ""} />
    </Sheet>
  );
}

function GroupTable({ rows, label }: { rows: GroupRow[]; label: string }) {
  if (!rows.length) return <Empty text="No sessions recorded for this cycle yet." />;
  const sum = (k: "sessions" | "registrations" | "girls") => rows.reduce((n, r) => n + r[k], 0);
  return (
    <table className="er-table">
      <thead>
        <tr>
          <th>{label}</th>
          <th className="num">Sessions</th>
          <th className="num">Registrations</th>
          <th className="num">Per session</th>
          <th className="num">Girls</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td style={{ fontWeight: 600 }}>{r.label}</td>
            <td className="num">{fmt(r.sessions)}</td>
            <td className="num">{fmt(r.registrations)}</td>
            <td className="num">{fmt(Math.round((r.registrations / r.sessions) * 10) / 10)}</td>
            <td className="num">
              {fmt(r.girls)} <span style={{ color: T.muted }}>({pct(r.girls, r.registrations)}%)</span>
            </td>
          </tr>
        ))}
        <tr className="er-total">
          <td>Total</td>
          <td className="num">{fmt(sum("sessions"))}</td>
          <td className="num">{fmt(sum("registrations"))}</td>
          <td className="num">{sum("sessions") ? fmt(Math.round((sum("registrations") / sum("sessions")) * 10) / 10) : "—"}</td>
          <td className="num">
            {fmt(sum("girls"))} <span style={{ color: T.muted }}>({pct(sum("girls"), sum("registrations"))}%)</span>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function Sessions({ m, n }: { m: ISReportModel; n: string }) {
  const s = m.sessions;
  const sum = (k: "registrations" | "girls" | "boys" | "ngo" | "added") => s.reduce((n, r) => n + r[k], 0);
  return (
    <Sheet>
      <Head n={n} title="Sessions held" lead="Every session of the cycle, in date order" />
      {!s.length ? (
        <Empty text="No sessions recorded for this cycle yet." />
      ) : (
        <table className="er-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Session</th>
              <th>Presenter</th>
              <th className="num">Registered</th>
              <th className="num">Girls</th>
              <th className="num">Boys</th>
              <th className="num">NGO</th>
              <th className="num">Added</th>
            </tr>
          </thead>
          <tbody>
            {s.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: "nowrap" }}>{shortDate(r.date)}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{r.name}</div>
                  <div style={{ color: T.muted, fontSize: "8pt" }}>{r.place}</div>
                </td>
                <td>{r.presenter}</td>
                <td className="num" style={{ fontWeight: 700 }}>{fmt(r.registrations)}</td>
                <td className="num">{fmt(r.girls)}</td>
                <td className="num">{fmt(r.boys)}</td>
                <td className="num">{fmt(r.ngo)}</td>
                <td className="num">{fmt(r.added)}</td>
              </tr>
            ))}
            <tr className="er-total">
              <td colSpan={3}>Total · {fmt(s.length)} sessions</td>
              <td className="num">{fmt(sum("registrations"))}</td>
              <td className="num">{fmt(sum("girls"))}</td>
              <td className="num">{fmt(sum("boys"))}</td>
              <td className="num">{fmt(sum("ngo"))}</td>
              <td className="num">{fmt(sum("added"))}</td>
            </tr>
          </tbody>
        </table>
      )}
      {(m.content.photos?.sessions?.length ?? 0) > 0 && (
        <>
          <H3>Photos of the sessions</H3>
          <Photos photos={m.content.photos?.sessions} />
        </>
      )}
      <Note title="Comments" text={m.content.texts?.sessions_comment ?? ""} />
    </Sheet>
  );
}

function Registrants({ m, n }: { m: ISReportModel; n: string }) {
  const total = m.totals.registrations.total;
  return (
    <Sheet>
      <Head n={n} title="Who registered" lead="Home province, school grade, age and chosen exam center" />
      <H3>Home province</H3>
      <BarsOrEmpty items={m.homeProvinces} total={total} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10mm" }}>
        <div>
          <H3>School grade</H3>
          <BarsOrEmpty items={m.grades} total={total} color={T.navy} />
        </div>
        <div>
          <H3>Age at the session</H3>
          <BarsOrEmpty items={m.ages} total={total} color={T.orange} />
        </div>
      </div>
      <H3>Exam center chosen</H3>
      <BarsOrEmpty items={m.examCenters} total={total} color={T.navy} />
      <Note title="Comments" text={m.content.texts?.registrants_comment ?? ""} />
    </Sheet>
  );
}

function Schools({ m, n }: { m: ISReportModel; n: string }) {
  const t = m.totals;
  return (
    <Sheet>
      <Head n={n} title="Schools and partner NGOs" lead={`The ${TOP_SCHOOLS} high schools with the most registrations, and NGO referrals`} />
      <H3>High schools</H3>
      {!m.schools.length ? (
        <Empty text={NONE} />
      ) : (
        <table className="er-table er-keep">
          <thead>
            <tr>
              <th style={{ width: "8%" }}>#</th>
              <th>High school</th>
              <th className="num">Registrations</th>
              <th className="num">Girls</th>
            </tr>
          </thead>
          <tbody>
            {m.schools.map((s, i) => (
              <tr key={s.name}>
                <td style={{ color: T.muted }}>{i + 1}</td>
                <td style={{ fontWeight: 600 }}>{s.name}</td>
                <td className="num">{fmt(s.total)}</td>
                <td className="num">
                  {fmt(s.girls)} <span style={{ color: T.muted }}>({pct(s.girls, s.total)}%)</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <H3>Partner NGOs</H3>
      {t.ngo ? (
        <>
          <p>
            {fmt(t.ngo)} of the {fmt(t.ngoAnswered)} students asked ({pct(t.ngo, t.ngoAnswered)}%) registered through a partner NGO.
          </p>
          <Bars items={m.ngos} total={t.ngo} color={T.orange} />
        </>
      ) : (
        <Empty text="No student registered through a partner NGO." />
      )}
      <Note title="Comments" text={m.content.texts?.schools_comment ?? ""} />
    </Sheet>
  );
}
