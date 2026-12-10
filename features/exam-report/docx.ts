/**
 * Word (.docx) version of the Exam Report — same sections, numbering, figures,
 * tables and photos as the printable page. Charts are drawn on a canvas and
 * placed as images. docx is loaded only when someone clicks "Download Word".
 */
import type { IBorderOptions, ITableCellOptions, Paragraph as TParagraph, Table as TTable, TextRun as TTextRun, ImageRun as TImageRun } from "docx";
import { fetchReportImage, type ReportImage } from "@/app/report/students/[studentId]/reportImages";
import { reportPhotoUrl } from "@/services/annualReportService";
import type { ReportPhoto } from "./content";
import {
  bandBelowMinimum,
  bandPctLabel,
  bandPointsLabel,
  describeDates,
  distributionFinding,
  DISTRIBUTION_HOW_TO_READ,
  DISTRIBUTION_LEAD,
  fmt,
  lines,
  paragraphs,
  pct,
  placeHowToRead,
  reportSections,
  sectionNumber,
  keyFindings,
  ruleFindings,
  RULES_HOW_TO_READ,
  subjectFindings,
  SUBJECTS_HOW_TO_READ,
  summarySentence,
  type Count,
  type ExamReportModel,
  type PlaceRow,
  type Stat,
  type SubjectRow,
} from "./model";

const NAVY = "00427A";
const ORANGE = "F28C28";
const CYAN = "1BA1E2";
const INK = "1E293B";
const MUTED = "64748B";
const LINE = "E2E8F0";
const SOFT = "EEF4FA";
const RED = "DC2626";
const GREEN = "16A34A";
const FONT = "Calibri";

type Png = { data: ArrayBuffer; width: number; height: number };

function canvas(w: number, h: number) {
  const scale = 2; // drawn at 2× for sharp printing
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}

async function toPng(c: HTMLCanvasElement, width: number, height: number): Promise<Png | null> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  return blob ? { data: await blob.arrayBuffer(), width, height } : null;
}

/** Horizontal bars with a label column and the value (optionally its share of `total`). */
export async function barChart(items: { label: string; value: number }[], color: string, o: { total?: number; suffix?: string } = {}): Promise<Png | null> {
  const shown = items.filter((b) => b.value > 0);
  if (!shown.length || typeof document === "undefined") return null;
  const W = 620;
  const rowH = 26;
  const H = shown.length * rowH + 8;
  const cv = canvas(W, H);
  if (!cv) return null;
  const { c, ctx } = cv;
  const labelW = 260;
  const max = Math.max(...shown.map((b) => b.value));
  ctx.textBaseline = "middle";
  shown.forEach((b, i) => {
    const y = 4 + i * rowH;
    ctx.fillStyle = `#${INK}`;
    ctx.font = "13px Calibri, Arial, sans-serif";
    let label = b.label;
    while (ctx.measureText(label).width > labelW - 10 && label.length > 4) label = `${label.slice(0, -2)}…`;
    ctx.fillText(label, 0, y + rowH / 2);
    const bw = Math.max(3, ((W - labelW - 100) * b.value) / max);
    ctx.fillStyle = `#${color}`;
    ctx.beginPath();
    ctx.roundRect(labelW, y + 6, bw, rowH - 12, 3);
    ctx.fill();
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 13px Calibri, Arial, sans-serif";
    ctx.fillText(`${fmt(b.value)}${o.suffix ?? ""}${o.total ? ` (${pct(b.value, o.total)}%)` : ""}`, labelW + bw + 6, y + rowH / 2);
  });
  return toPng(c, W, H);
}

/**
 * 10 vertical bars (10%-of-max bands) with % and point labels; bands fully below
 * the minimum in light red, and a dashed red line at the minimum.
 */
async function histogram(s: SubjectRow): Promise<Png | null> {
  if (typeof document === "undefined") return null;
  const W = 620;
  const H = 232;
  const cv = canvas(W, H);
  if (!cv) return null;
  const { c, ctx } = cv;
  const top = 34;
  const base = H - 52;
  const gap = 6;
  const colW = (W - gap * 9) / 10;
  const peak = Math.max(1, ...s.bands);
  ctx.textAlign = "left";
  ctx.fillStyle = `#${MUTED}`;
  ctx.font = "10px Calibri, Arial, sans-serif";
  ctx.fillText("Number of candidates", 0, 10);
  ctx.textAlign = "center";
  s.bands.forEach((v, i) => {
    const x = i * (colW + gap);
    const h = ((base - top) * v) / peak;
    ctx.fillStyle = bandBelowMinimum(s, i) ? "#FCA5A5" : `#${CYAN}`;
    if (v) {
      ctx.beginPath();
      ctx.roundRect(x, base - h, colW, Math.max(1.5, h), [3, 3, 0, 0]);
      ctx.fill();
      ctx.fillStyle = `#${INK}`;
      ctx.font = "bold 11px Calibri, Arial, sans-serif";
      ctx.fillText(String(v), x + colW / 2, base - h - 6);
    }
    ctx.fillStyle = `#${MUTED}`;
    ctx.font = "10px Calibri, Arial, sans-serif";
    ctx.fillText(bandPctLabel(i), x + colW / 2, base + 14);
    ctx.font = "9px Calibri, Arial, sans-serif";
    ctx.fillText(bandPointsLabel(s, i), x + colW / 2, base + 26);
  });
  ctx.strokeStyle = `#${MUTED}`;
  ctx.beginPath();
  ctx.moveTo(0, base + 0.5);
  ctx.lineTo(W, base + 0.5);
  ctx.stroke();
  ctx.fillStyle = `#${MUTED}`;
  ctx.font = "10px Calibri, Arial, sans-serif";
  ctx.fillText("Score band: share of the maximum, with the same range in points underneath", W / 2, H - 6);
  if (s.threshold !== null && s.max > 0 && s.threshold > 0 && s.threshold < s.max) {
    const f = s.threshold / s.max;
    const x = Math.round((W - gap * 9) * f + gap * Math.floor(f * 10)) + 0.5;
    ctx.strokeStyle = `#${RED}`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(x, top - 14);
    ctx.lineTo(x, base);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `#${RED}`;
    ctx.font = "bold 10px Calibri, Arial, sans-serif";
    const label = `Minimum ${fmt(s.threshold)} pts`;
    const right = x + 4 + ctx.measureText(label).width <= W;
    ctx.textAlign = right ? "left" : "right";
    ctx.fillText(label, right ? x + 4 : x - 4, top - 6);
  }
  return toPng(c, W, H);
}

export async function downloadExamReportDocx(m: ExamReportModel) {
  const d = await import("docx");
  const { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, ImageRun, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } = d;
  const line: IBorderOptions = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  const none: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const noBorders = { top: none, bottom: none, left: none, right: none };
  const tableNoBorders = { ...noBorders, insideHorizontal: none, insideVertical: none };
  type Block = TParagraph | TTable;
  type Run = TTextRun | TImageRun;
  type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

  const t = (text: string, o: { bold?: boolean; color?: string; size?: number; italics?: boolean } = {}) =>
    new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, color: o.color, italics: o.italics });
  const p = (children: Run[], o: { align?: Align; before?: number; after?: number; keepNext?: boolean } = {}) =>
    new Paragraph({ alignment: o.align, keepNext: o.keepNext, spacing: { before: o.before ?? 0, after: o.after ?? 120, line: 288 }, children });
  const para = (text: string, o: { bold?: boolean; italics?: boolean; color?: string; size?: number } = {}) => p([t(text, o)], { align: AlignmentType.JUSTIFIED });
  const paras = (text?: string) => paragraphs(text).map((x) => para(x));
  const muted = (text: string, keepNext = false) => p([t(text, { color: MUTED, size: 17, italics: true })], { after: 160, keepNext });
  const empty = (text = "No exam results recorded for this cycle yet.") => para(text, { italics: true, color: MUTED });
  const cell = (children: TParagraph[], o: { width?: number; fill?: string; borders?: ITableCellOptions["borders"]; margin?: number } = {}) =>
    new TableCell({
      width: o.width != null ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
      borders: o.borders ?? { top: line, bottom: line, left: none, right: none },
      shading: o.fill ? { type: ShadingType.CLEAR, color: "auto", fill: o.fill } : undefined,
      margins: { top: o.margin ?? 60, bottom: o.margin ?? 60, left: 100, right: 100 },
      children,
    });
  const img = (im: { data: ArrayBuffer; width: number; height: number }, maxW: number, maxH: number, type: "png" | "jpg" = "jpg") => {
    const s = Math.min(maxW / im.width, maxH / im.height);
    return new ImageRun({ type, data: im.data, transformation: { width: Math.round(im.width * s), height: Math.round(im.height * s) } });
  };

  // ---- Pieces --------------------------------------------------------------
  // Every chapter starts on a new page (the contents page comes first in the same Word section).
  const chapter = (n: string, title: string, lead?: string): Block[] => {
    // "Page break before" on the heading (not a separate break) so a page that is already full never leaves a blank one.
    const out: Block[] = [];
    out.push(
      new Paragraph({ pageBreakBefore: true, spacing: { after: 40 }, children: [t(`${n} · WRITTEN EXAM`, { bold: true, color: ORANGE, size: 17 })] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 60 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: NAVY, space: 4 } },
        children: [new TextRun({ text: title, font: FONT, size: 42, bold: true, color: NAVY })],
      }),
    );
    out.push(lead ? p([t(lead, { italics: true, color: MUTED })], { before: 120, after: 200 }) : p([], { after: 120 }));
    return out;
  };
  const h3 = (text: string) =>
    new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 240, after: 100 }, children: [new TextRun({ text, font: FONT, size: 25, bold: true, color: NAVY })] });
  const note = (title: string, text?: string): Block[] =>
    text?.trim()
      ? [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableNoBorders,
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  cell([p([t(title.toUpperCase(), { bold: true, color: ORANGE, size: 19 })], { after: 60 }), ...paragraphs(text).map((x) => p([t(x)], { align: AlignmentType.JUSTIFIED, after: 80 }))], {
                    fill: "FFF5EB",
                    borders: { ...noBorders, left: { style: BorderStyle.SINGLE, size: 24, color: ORANGE } },
                    margin: 120,
                  }),
                ],
              }),
            ],
          }),
          p([], { after: 120 }),
        ]
      : [];
  // Plain-language explanation box: a title, an optional lead sentence and bullet points.
  const explain = (title: string, items: string[], o: { lead?: string; color?: string; fill?: string } = {}): Block[] =>
    items.length || o.lead
      ? [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableNoBorders,
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  cell(
                    [
                      p([t(title.toUpperCase(), { bold: true, color: o.color ?? CYAN, size: 18 })], { after: 60 }),
                      ...(o.lead ? [p([t(o.lead, { bold: true, size: 20 })], { after: 80 })] : []),
                      ...items.map((x) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60, line: 276 }, children: [t(x, { size: 19 })] })),
                    ],
                    { fill: o.fill ?? "EEF7FD", borders: { ...noBorders, left: { style: BorderStyle.SINGLE, size: 24, color: o.color ?? CYAN } }, margin: 120 },
                  ),
                ],
              }),
            ],
          }),
          p([], { after: 140 }),
        ]
      : [];
  const tiles = (items: { value: string; label: string; tone?: "accent" | "red" }[]): Block[] => [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...tableNoBorders, insideVertical: { style: BorderStyle.SINGLE, size: 24, color: "FFFFFF" } },
      rows: [
        new TableRow({
          cantSplit: true,
          children: items.map((x) => {
            const accent = x.tone === "accent";
            const valueColor = accent ? "FFFFFF" : x.tone === "red" ? RED : NAVY;
            return cell([p([t(x.value, { bold: true, size: 36, color: valueColor })], { after: 0 }), p([t(x.label, { size: 17, color: accent ? "FFFFFF" : MUTED })], { after: 0 })], {
              width: 100 / items.length,
              fill: accent ? NAVY : SOFT,
              borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 18, color: accent ? ORANGE : x.tone === "red" ? RED : CYAN } },
              margin: 110,
            });
          }),
        }),
      ],
    }),
    p([], { after: 160 }),
  ];
  type CellSpec = string | { text: string; bold?: boolean; color?: string; italics?: boolean };
  const table = (head: string[], rows: CellSpec[][], o: { foot?: string[]; numeric?: number[]; widths?: number[] } = {}): Block[] => {
    const num = new Set(o.numeric ?? []);
    const mk = (cells: CellSpec[], kind: "head" | "body" | "foot", zebra = false) =>
      new TableRow({
        tableHeader: kind === "head",
        cantSplit: true,
        children: cells.map((c, i) => {
          const spec = typeof c === "string" ? { text: c } : c;
          return cell(
            [p([t(spec.text, { bold: kind !== "body" || spec.bold, color: kind === "head" ? "FFFFFF" : spec.color, italics: spec.italics, size: 18 })], { after: 0, align: num.has(i) ? AlignmentType.RIGHT : AlignmentType.LEFT })],
            {
              width: o.widths?.[i],
              fill: kind === "head" ? NAVY : kind === "foot" ? SOFT : zebra ? "F8FAFC" : undefined,
              borders: kind === "foot" ? { top: { style: BorderStyle.SINGLE, size: 10, color: NAVY }, bottom: none, left: none, right: none } : undefined,
            },
          );
        }),
      });
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableNoBorders,
        rows: [mk(head, "head"), ...rows.map((r, i) => mk(r, "body", i % 2 === 1)), ...(o.foot ? [mk(o.foot, "foot")] : [])],
      }),
      p([], { after: 160 }),
    ];
  };
  const genderLine = (c: Count, label: string): Block[] =>
    c.total
      ? [
          p(
            [
              t(`${label}: `, { color: MUTED, size: 19 }),
              t(`Female ${fmt(c.female)} (${pct(c.female, c.total)}%)`, { bold: true, color: ORANGE, size: 19 }),
              t("   ·   ", { color: MUTED, size: 19 }),
              t(`Male ${fmt(c.male)} (${pct(c.male, c.total)}%)`, { bold: true, color: NAVY, size: 19 }),
              ...(c.other ? [t(`   ·   Other / not recorded ${fmt(c.other)}`, { color: MUTED, size: 19 })] : []),
            ],
            { after: 120 },
          ),
        ]
      : [];
  const chart = async (png: Promise<Png | null>, maxH = 400): Promise<Block[]> => {
    const im = await png;
    return im ? [p([img(im, 600, maxH, "png")], { after: 160 })] : [empty()];
  };

  // Photos: fetched once, resized; one = full width, more = two per row; captions under each.
  const photoCache = new Map<string, ReportImage | null>();
  const loadPhoto = async (path: string) => {
    if (!photoCache.has(path)) photoCache.set(path, await fetchReportImage(reportPhotoUrl(path, 768), 1000));
    return photoCache.get(path) ?? null;
  };
  const photos = async (list?: ReportPhoto[]): Promise<Block[]> => {
    const loaded = (await Promise.all((list ?? []).map(async (ph) => ({ ph, im: await loadPhoto(ph.path) })))).filter((x): x is { ph: ReportPhoto; im: ReportImage } => !!x.im);
    if (!loaded.length) return [];
    const caption = (ph: ReportPhoto) => (ph.caption?.trim() ? [p([t(ph.caption, { italics: true, color: MUTED, size: 17 })], { align: AlignmentType.CENTER, after: 0 })] : []);
    if (loaded.length === 1) {
      return [p([img(loaded[0].im, 600, 330)], { align: AlignmentType.CENTER, after: 40 }), ...caption(loaded[0].ph), p([], { after: 160 })];
    }
    const rows: InstanceType<typeof TableRow>[] = [];
    for (let i = 0; i < loaded.length; i += 2) {
      rows.push(
        new TableRow({
          cantSplit: true,
          children: [loaded[i], loaded[i + 1]].map((x) =>
            cell(x ? [p([img(x.im, 290, 200)], { align: AlignmentType.CENTER, after: 40 }), ...caption(x.ph)] : [p([])], { width: 50, borders: noBorders, margin: 40 }),
          ),
        }),
      );
    }
    return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: tableNoBorders, rows }), p([], { after: 160 })];
  };

  const stat = (s: Stat | null, k: keyof Stat) => (s ? fmt(s[k]) : "—");
  const placeTable = (rows: PlaceRow[], label: string, withProvince: boolean): Block[] => {
    if (!rows.length) return [empty()];
    const score = (v: number | null) => (v === null ? "—" : `${fmt(v)}%`);
    const cells = (r: PlaceRow) => [
      fmt(r.sat),
      fmt(r.passed),
      r.sat ? `${pct(r.passed, r.sat)}%` : "—",
      score(r.avg),
      score(r.min),
      score(r.max),
      ...r.rulePassed.map((v) => (r.sat ? `${fmt(v)} (${pct(v, r.sat)}%)` : fmt(v))),
    ];
    const ruleCols = m.placeRules.length;
    const ruleW = ruleCols ? Math.min(14, Math.floor(28 / ruleCols)) : 0;
    const firstW = 100 - 6 * 8 - ruleW * ruleCols;
    return table(
      [label, "Candidates", "Passed", "Pass rate", "Average", "Lowest", "Highest", ...m.placeRules.map((r) => `Met ${r}`)],
      rows.map((r) => [{ text: withProvince && r.province ? `${r.name} (${r.province})` : r.name, bold: true }, ...cells(r)]),
      {
        foot: ["Total", ...cells(m.placeTotal)],
        numeric: Array.from({ length: 6 + ruleCols }, (_, i) => i + 1),
        widths: [firstW, ...Array(6).fill(8), ...Array(ruleCols).fill(ruleW)],
      },
    );
  };

  // ---- Sections ------------------------------------------------------------
  const texts = m.content.texts ?? {};
  const sectionBlocks = async (key: string, n: string, title: string, customId?: string): Promise<Block[]> => {
    switch (key) {
      case "intro":
        return [
          ...chapter(n, "Introduction", "Assessing readiness for intensive IT training"),
          ...(texts.intro?.trim() ? paras(texts.intro) : [para(summarySentence(m))]),
          ...(texts.method?.trim() ? [h3("How the exam was organised"), ...paras(texts.method)] : []),
          ...(await photos(m.content.photos?.intro)),
          ...(m.papers.length
            ? [
                h3("Exam papers"),
                ...table(
                  ["Paper", "Subjects (max points)", "Questions", "Max points", "Candidates"],
                  m.papers.map((pp) => [
                    { text: pp.name, bold: true },
                    pp.subjects.length ? pp.subjects.join(", ") : "—",
                    `${fmt(pp.questions)}${pp.cancelled ? ` (${pp.cancelled} cancelled)` : ""}`,
                    fmt(pp.max),
                    fmt(pp.sat),
                  ]),
                  { numeric: [2, 3, 4], widths: [22, 38, 14, 13, 13] },
                ),
              ]
            : []),
        ];
      case "glance":
        if (!m.registered.total) return [...chapter(n, title), empty("No candidates registered for this cycle yet.")];
        return [
          ...chapter(n, title, "Who registered, who sat the exam and how many passed."),
          ...tiles([
            { value: fmt(m.registered.total), label: "Registered candidates" },
            { value: fmt(m.sat.total), label: `Sat the exam (${m.attendanceRate ?? 0}% attendance)` },
            ...(m.passRate !== null
              ? [
                  { value: fmt(m.passed.total), label: `Passed (${m.passRate}% of those who sat)`, tone: "accent" as const },
                  { value: fmt(m.failed.total), label: "Did not meet the pass rules", tone: "red" as const },
                ]
              : [{ value: fmt(m.absent), label: "Absent" }]),
          ]),
          ...table(
            ["Candidates", "Female", "Male", "Other / not recorded", "Total"],
            (
              [
                ["Registered", m.registered],
                ["Sat the exam", m.sat],
                ...(m.passRate !== null ? ([["Passed", m.passed], ["Did not pass", m.failed]] as const) : []),
              ] as const
            ).map(([label, c]) => [{ text: label, bold: true }, fmt(c.female), fmt(c.male), fmt(c.other), { text: fmt(c.total), bold: true }]),
            { numeric: [1, 2, 3, 4], widths: [32, 17, 17, 17, 17] },
          ),
          para(`${fmt(m.absent)} registered candidate${m.absent === 1 ? "" : "s"} did not sit any paper.`),
          ...(m.partial > 0 ? [para(`${fmt(m.partial)} sat only part of the exam; a missing paper counts as not passed.`)] : []),
          ...(m.excluded > 0 ? [para(`${fmt(m.excluded)} were excluded (e.g. cheating, duplicates) and are left out of the pass/fail figures.`)] : []),
          ...genderLine(m.sat, "Candidates who sat the exam"),
          ...(m.passRate !== null ? genderLine(m.passed, "Candidates who passed") : []),
          ...note("Comments", texts.glance_comment),
        ];
      case "rules": {
        const sat = m.passed.total + m.failed.total;
        return [
          ...chapter(n, title, "Candidates had to reach the minimum in every rule; strength in one subject does not compensate for falling below the minimum in another."),
          ...table(
            ["Pass rule", "Met", "Not met", "% not met", "Failed only this rule"],
            m.rules.map((r) => [{ text: r.label, bold: true }, fmt(r.passed), { text: fmt(r.failed), bold: true, color: RED }, `${pct(r.failed, sat)}%`, fmt(r.failedOnly)]),
            { foot: ["Passed every rule", fmt(m.passed.total), fmt(m.failed.total), `${pct(m.failed.total, sat)}%`, ""], numeric: [1, 2, 3, 4], widths: [44, 12, 12, 13, 19] },
          ),
          ...(m.partial > 0
            ? [muted(`"Not met" includes the ${fmt(m.partial)} candidates who did not sit every paper: a rule on a paper they missed counts as not met. The Subject performance section only counts candidates who sat each paper.`)]
            : []),
          ...explain("In short", ruleFindings(m)),
          ...explain("How to read this table", RULES_HOW_TO_READ, { color: MUTED, fill: "F8FAFC" }),
          h3("Why candidates did not pass"),
          muted("Each candidate who did not pass appears once, under the combination of rules they missed.", true),
          ...(await chart(barChart(m.failureMix, RED, { total: m.failed.total }))),
          ...note("Comments", texts.rules_comment),
        ];
      }
      case "subjects":
        return [
          ...chapter(n, title, "Assessment domains: points available, the minimum required and how candidates scored."),
          ...(!m.hasResults
            ? [empty()]
            : table(
                ["Subject", "Max", "Minimum", "Average", "Median", "Lowest", "Highest", "Std dev", "Below minimum"],
                m.subjects.map((s) => [
                  { text: s.name, bold: !s.isPaperTotal, italics: s.isPaperTotal },
                  fmt(s.max),
                  s.threshold === null ? "—" : fmt(s.threshold),
                  { text: s.stat ? `${fmt(s.stat.mean)} (${pct(s.stat.mean, s.max)}%)` : "—", bold: true, color: NAVY },
                  stat(s.stat, "median"),
                  stat(s.stat, "min"),
                  stat(s.stat, "max"),
                  stat(s.stat, "sd"),
                  s.below === null || !s.stat ? "—" : { text: `${fmt(s.below)} (${pct(s.below, s.stat.n)}%)`, bold: true, color: RED },
                ]),
                { numeric: [1, 2, 3, 4, 5, 6, 7, 8], widths: [22, 7, 9, 13, 8, 8, 8, 8, 17] },
              )),
          muted("Figures cover candidates who sat each paper (excluded candidates left out)."),
          ...(m.hasResults ? explain("In short", subjectFindings(m)) : []),
          ...explain("How to read this table", SUBJECTS_HOW_TO_READ, { color: MUTED, fill: "F8FAFC" }),
          ...(m.hasResults
            ? [
                h3("Average score as a share of the maximum"),
                ...(await chart(barChart(m.subjects.filter((s) => !s.isPaperTotal && s.stat).map((s) => ({ label: s.name, value: pct(s.stat!.mean, s.max) })), NAVY, { suffix: "%" }))),
              ]
            : []),
          ...note("Analysis", texts.subjects_comment),
        ];
      case "distribution": {
        const rows = m.subjects.filter((s) => s.stat);
        const out: Block[] = [...chapter(n, title, DISTRIBUTION_LEAD)];
        if (!rows.length) return [...out, empty()];
        out.push(...explain("How to read these charts", DISTRIBUTION_HOW_TO_READ, { color: MUTED, fill: "F8FAFC" }));
        for (const s of rows) {
          out.push(
            p(
              [
                t(s.name, { bold: true, color: NAVY, size: 22 }),
                t(`   ${fmt(s.stat!.n)} candidates · average ${fmt(s.stat!.mean)} / ${fmt(s.max)} pts${s.threshold !== null ? ` · minimum ${fmt(s.threshold)} pts` : ""}`, { color: MUTED, size: 17 }),
              ],
              { before: 120, after: 60 },
            ),
            ...(await chart(histogram(s), 232)),
          );
          const finding = distributionFinding(s);
          if (finding) out.push(p([t(finding, { size: 18 })], { after: 160 }));
        }
        return out;
      }
      case "gender": {
        if (!m.hasResults) return [...chapter(n, title), empty()];
        const rate = (pp: number, f: number) => (pp + f > 0 ? `${pct(pp, pp + f)}%` : "—");
        return [
          ...chapter(n, title, "Average score per subject and pass rate for female and male candidates."),
          ...(m.passRate !== null
            ? tiles([
                { value: rate(m.passed.female, m.failed.female), label: `Female pass rate (${fmt(m.passed.female)} passed)` },
                { value: rate(m.passed.male, m.failed.male), label: `Male pass rate (${fmt(m.passed.male)} passed)` },
                { value: `${m.passRate}%`, label: "Overall pass rate", tone: "accent" },
              ])
            : []),
          ...table(
            ["Subject", "Max", "Female average", "Male average", "Difference"],
            m.subjects.map((s) => {
              const f = s.byGender.female?.mean;
              const ma = s.byGender.male?.mean;
              const diff = f != null && ma != null ? Math.round((f - ma) * 100) / 100 : null;
              return [
                { text: s.name, bold: !s.isPaperTotal, italics: s.isPaperTotal },
                fmt(s.max),
                f != null ? fmt(f) : "—",
                ma != null ? fmt(ma) : "—",
                {
                  text: diff === null ? "—" : diff > 0 ? `+${fmt(diff)} female` : diff < 0 ? `+${fmt(-diff)} male` : "equal",
                  color: diff === null || diff === 0 ? MUTED : diff > 0 ? ORANGE : NAVY,
                },
              ];
            }),
            { numeric: [1, 2, 3, 4], widths: [34, 10, 18, 18, 20] },
          ),
        ];
      }
      case "centers":
        return [
          ...chapter(n, title, `Where candidates sat the exam. Scores are the total of all papers, as a share of the maximum (${fmt(m.totalMax)} points).`),
          ...placeTable(m.centers, "Exam center", true),
          ...explain("How to read this table", placeHowToRead(m), { color: MUTED, fill: "F8FAFC" }),
          ...note("Comments", texts.centers_comment),
        ];
      case "provinces":
        return [
          ...chapter(n, title, `Where candidates come from. Scores are the total of all papers, as a share of the maximum (${fmt(m.totalMax)} points).`),
          ...placeTable(m.provinces, "Province", false),
          ...explain("How to read this table", placeHowToRead(m), { color: MUTED, fill: "F8FAFC" }),
          ...note("Comments", texts.provinces_comment),
        ];
      case "top": {
        const papers = m.top[0]?.scores.map((s) => s.paper) ?? [];
        const restW = Math.floor(30 / Math.max(1, papers.length + 1));
        return [
          ...chapter(n, title, `The ${m.top.length} highest overall scores (all papers together).`),
          ...table(
            ["#", "Name", "Exam no.", "Province", ...papers, "Overall", "Result"],
            m.top.map((r) => [
              String(r.rank),
              { text: r.name, bold: true },
              r.examNumber,
              r.province ?? "—",
              ...r.scores.map((s) => `${fmt(s.score)} / ${fmt(s.max)}`),
              { text: `${fmt(r.pct)}%`, bold: true, color: NAVY },
              { text: r.passed ? "Passed" : "Not passed", bold: true, color: r.passed ? GREEN : RED },
            ]),
            {
              numeric: [0, ...papers.map((_, i) => 4 + i), 4 + papers.length],
              widths: [5, 24, 11, 15, ...papers.map(() => restW), restW, 15],
            },
          ),
        ];
      }
      case "recommendations":
        return [
          ...chapter(n, title),
          ...lines(texts.recommendations).map((l, i) =>
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: tableNoBorders,
              rows: [
                new TableRow({
                  cantSplit: true,
                  children: [
                    cell([p([t(String(i + 1), { bold: true, color: "FFFFFF", size: 20 })], { align: AlignmentType.CENTER, after: 0 })], { width: 6, fill: ORANGE, borders: noBorders, margin: 80 }),
                    cell([p([t(l)], { after: 0 })], { width: 94, fill: SOFT, borders: noBorders, margin: 80 }),
                  ],
                }),
              ],
            }),
          ).flatMap((tbl) => [tbl, p([], { after: 80 })]),
        ];
      case "conclusion":
        return [...chapter(n, title), ...paras(texts.conclusion), ...(await photos(m.content.photos?.conclusion))];
      default: {
        const c = m.content.custom?.find((x) => x.id === customId);
        if (!c) return [];
        return [...chapter(n, title), ...paras(c.text), ...(await photos(c.photos))];
      }
    }
  };

  const sections = reportSections(m);
  const body: Block[] = [];
  for (const [i, s] of sections.entries()) body.push(...(await sectionBlocks(s.key, sectionNumber(i), s.title, s.customId)));

  // ---- Cover + contents ----------------------------------------------------
  const logoWhite = await fetch("/brand/pn-logo-white.png").then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  const coverPhoto = m.content.photos?.cover?.[0] ? await loadPhoto(m.content.photos.cover[0].path) : null;
  const banner = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableNoBorders,
    rows: [
      new TableRow({
        children: [
          cell(
            [
              ...(logoWhite ? [p([new ImageRun({ type: "png", data: logoWhite, transformation: { width: 160, height: 68 } })], { after: 600 })] : []),
              p([t(m.cycleName.toUpperCase(), { color: "FFFFFF", size: 20 })], { after: 80 }),
              p([t(m.title, { bold: true, color: "FFFFFF", size: 60 })], { after: 160 }),
              p([t(m.subtitle, { color: "D6E4F0", size: 26 })], { after: 0 }),
            ],
            { fill: NAVY, borders: { ...noBorders, bottom: { style: BorderStyle.SINGLE, size: 36, color: ORANGE } }, margin: 400 },
          ),
        ],
      }),
    ],
  });
  const fact = (label: string, value: string) =>
    cell([p([t(label.toUpperCase(), { bold: true, color: ORANGE, size: 15 })], { after: 40 }), p([t(value, { bold: true, color: NAVY, size: 19 })], { after: 0 })], { width: 33, borders: noBorders });
  const cover: Block[] = [
    banner,
    p([], { after: 300 }),
    ...(coverPhoto ? [p([img(coverPhoto, 620, 420)], { align: AlignmentType.CENTER, after: 300 })] : [p([], { after: 3000 })]),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...tableNoBorders, top: line },
      rows: [new TableRow({ children: [fact("Exam date", describeDates(m.dates) ?? "—"), fact("Prepared by", m.preparedBy), fact("Report date", m.generatedOn)] })],
    }),
  ];
  const contents: Block[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: ORANGE, space: 4 } },
      children: [new TextRun({ text: "Contents", font: FONT, size: 42, bold: true, color: NAVY })],
    }),
    ...sections.map((s, i) => p([t(`${sectionNumber(i)}    `, { bold: true, color: ORANGE, size: 23 }), t(s.title, { bold: true, color: NAVY, size: 23 })], { after: 120 })),
    p([], { after: 300 }),
    ...explain("Key results", keyFindings(m), { lead: summarySentence(m), color: NAVY, fill: SOFT }),
  ];

  const margins = { top: 1000, bottom: 1000, left: 1000, right: 1000 };
  const doc = new Document({
    creator: "PNC Selection",
    title: `PNC ${m.title} - ${m.cycleName}`,
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    features: { updateFields: false },
    sections: [
      { properties: { page: { margin: margins } }, children: cover },
      {
        properties: { page: { margin: margins } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 4 } },
                tabStops: [{ type: "right", position: 9900 }],
                children: [
                  new TextRun({ font: FONT, size: 15, color: MUTED, text: `Passerelles numériques Cambodia · ${m.title}` }),
                  new TextRun({ font: FONT, size: 16, bold: true, color: NAVY, children: ["\t", PageNumber.CURRENT] }),
                ],
              }),
            ],
          }),
        },
        children: [...contents, ...body],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `PNC ${m.title} - ${m.cycleName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
