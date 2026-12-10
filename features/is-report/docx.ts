/**
 * Word (.docx) version of the Information Sessions Report — same sections,
 * figures and tables as the printable page, in the Exam Report's style. Bar
 * charts are drawn on a canvas and placed as images. docx is loaded only when
 * someone clicks "Download Word".
 */
import type { IBorderOptions, ITableCellOptions, Paragraph as TParagraph, Table as TTable, TextRun as TTextRun, ImageRun as TImageRun } from "docx";
import { fetchReportImage, type ReportImage } from "@/app/report/students/[studentId]/reportImages";
import { barChart } from "@/features/exam-report/docx";
import { reportPhotoUrl } from "@/services/annualReportService";
import type { ReportPhoto } from "./content";
import { describeDates, fmt, isReportSections, lines, paragraphs, pct, shortDate, summarySentence, TOP_SCHOOLS, type Bar, type GroupRow, type ISReportModel } from "./model";

const NAVY = "00427A";
const ORANGE = "F28C28";
const CYAN = "1BA1E2";
const INK = "1E293B";
const MUTED = "64748B";
const LINE = "E2E8F0";
const SOFT = "EEF4FA";
const FONT = "Calibri";

export async function downloadISReportDocx(m: ISReportModel) {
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
    new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, color: o.color ?? INK, italics: o.italics });
  const p = (children: Run[], o: { align?: Align; before?: number; after?: number } = {}) =>
    new Paragraph({ alignment: o.align, spacing: { before: o.before ?? 0, after: o.after ?? 120, line: 288 }, children });
  const para = (text: string) => p([t(text)], { align: AlignmentType.JUSTIFIED });
  const empty = (text = "No registrations recorded for this cycle yet.") => p([t(text, { italics: true, color: MUTED })]);
  const cell = (children: TParagraph[], o: { width?: number; fill?: string; borders?: ITableCellOptions["borders"]; margin?: number; columnSpan?: number } = {}) =>
    new TableCell({
      width: o.width != null ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
      columnSpan: o.columnSpan,
      borders: o.borders ?? { top: line, bottom: line, left: none, right: none },
      shading: o.fill ? { type: ShadingType.CLEAR, color: "auto", fill: o.fill } : undefined,
      margins: { top: o.margin ?? 60, bottom: o.margin ?? 60, left: 100, right: 100 },
      children,
    });

  const chapter = (n: string, title: string, lead?: string): Block[] => [
    new Paragraph({ pageBreakBefore: true, spacing: { after: 40 }, children: [t(`${n} · INFORMATION SESSIONS`, { bold: true, color: ORANGE, size: 17 })] }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 60 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: NAVY, space: 4 } },
      children: [new TextRun({ text: title, font: FONT, size: 42, bold: true, color: NAVY })],
    }),
    lead ? p([t(lead, { italics: true, color: MUTED })], { before: 120, after: 200 }) : p([], { after: 120 }),
  ];
  const h3 = (text: string) =>
    new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 }, keepNext: true, children: [new TextRun({ text, font: FONT, size: 25, bold: true, color: NAVY })] });
  const tiles = (items: { value: string; label: string; accent?: boolean }[]): Block[] => [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...tableNoBorders, insideVertical: { style: BorderStyle.SINGLE, size: 24, color: "FFFFFF" } },
      rows: [
        new TableRow({
          cantSplit: true,
          children: items.map((x) =>
            cell([p([t(x.value, { bold: true, size: 36, color: x.accent ? "FFFFFF" : NAVY })], { after: 0 }), p([t(x.label, { size: 17, color: x.accent ? "FFFFFF" : MUTED })], { after: 0 })], {
              width: 100 / items.length,
              fill: x.accent ? NAVY : SOFT,
              borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 18, color: x.accent ? ORANGE : CYAN } },
              margin: 110,
            }),
          ),
        }),
      ],
    }),
    p([], { after: 120 }),
  ];
  type CellSpec = string | { text: string; bold?: boolean; color?: string; sub?: string };
  const table = (head: string[], rows: CellSpec[][], o: { foot?: CellSpec[]; numeric?: number[]; widths?: number[]; footSpan?: number } = {}): Block[] => {
    const num = new Set(o.numeric ?? []);
    const mk = (cells: CellSpec[], kind: "head" | "body", zebra = false) =>
      new TableRow({
        tableHeader: kind === "head",
        cantSplit: true,
        children: cells.map((c, i) => {
          const spec = typeof c === "string" ? { text: c } : c;
          return cell(
            [
              p([t(spec.text, { bold: kind === "head" || spec.bold, color: kind === "head" ? "FFFFFF" : spec.color, size: 18 })], { after: 0, align: num.has(i) ? AlignmentType.RIGHT : AlignmentType.LEFT }),
              ...(spec.sub ? [p([t(spec.sub, { color: MUTED, size: 15 })], { after: 0 })] : []),
            ],
            { width: o.widths?.[i], fill: kind === "head" ? NAVY : zebra ? "F8FAFC" : undefined },
          );
        }),
      });
    const footRow = o.foot ? mkFoot() : null;
    function mkFoot() {
      // A spanned first cell shifts the remaining cells' column index (for right alignment).
      const cells = o.foot!;
      const shift = o.footSpan ? o.footSpan - 1 : 0;
      return new TableRow({
        cantSplit: true,
        children: cells.map((c, j) => {
          const i = j === 0 ? 0 : j + shift;
          const spec = typeof c === "string" ? { text: c } : c;
          return cell([p([t(spec.text, { bold: true, size: 18 })], { after: 0, align: num.has(i) ? AlignmentType.RIGHT : AlignmentType.LEFT })], {
            columnSpan: j === 0 && o.footSpan ? o.footSpan : undefined,
            fill: SOFT,
            borders: { top: { style: BorderStyle.SINGLE, size: 10, color: NAVY }, bottom: none, left: none, right: none },
          });
        }),
      });
    }
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableNoBorders,
        rows: [mk(head, "head"), ...rows.map((r, i) => mk(r, "body", i % 2 === 1)), ...(footRow ? [footRow] : [])],
      }),
      p([], { after: 160 }),
    ];
  };
  const chart = async (items: Bar[], color: string, total?: number): Promise<Block[]> => {
    if (!items.some((b) => b.value > 0)) return [empty()];
    const im = await barChart(items, color, { total });
    if (!im) return [empty()];
    const s = Math.min(600 / im.width, 520 / im.height);
    return [p([new ImageRun({ type: "png", data: im.data, transformation: { width: Math.round(im.width * s), height: Math.round(im.height * s) } })], { after: 160 })];
  };
  const perSession = (r: number, s: number) => (s ? fmt(Math.round((r / s) * 10) / 10) : "—");
  const groupTable = (rows: GroupRow[], label: string): Block[] => {
    if (!rows.length) return [empty("No sessions recorded for this cycle yet.")];
    const sum = (k: "sessions" | "registrations" | "girls") => rows.reduce((n, r) => n + r[k], 0);
    return table(
      [label, "Sessions", "Registrations", "Per session", "Girls"],
      rows.map((r) => [{ text: r.label, bold: true }, fmt(r.sessions), fmt(r.registrations), perSession(r.registrations, r.sessions), `${fmt(r.girls)} (${pct(r.girls, r.registrations)}%)`]),
      {
        foot: ["Total", fmt(sum("sessions")), fmt(sum("registrations")), perSession(sum("registrations"), sum("sessions")), `${fmt(sum("girls"))} (${pct(sum("girls"), sum("registrations"))}%)`],
        numeric: [1, 2, 3, 4],
        widths: [36, 14, 18, 14, 18],
      },
    );
  };

  const paras = (text?: string) => paragraphs(text).map((x) => para(x));
  const img = (im: { data: ArrayBuffer; width: number; height: number }, maxW: number, maxH: number) => {
    const sc = Math.min(maxW / im.width, maxH / im.height);
    return new ImageRun({ type: "jpg", data: im.data, transformation: { width: Math.round(im.width * sc), height: Math.round(im.height * sc) } });
  };
  // Staff comments: orange box under a section's figures.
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

  // ---- Sections ------------------------------------------------------------
  const texts = m.content.texts ?? {};
  const sectionList = isReportSections(m);
  const num = (key: string) => sectionList.find((x) => x.key === key)?.n ?? "";
  const tt = m.totals;
  const r = tt.registrations;
  const total = r.total;
  const summary: Block[] = [
    ...chapter(num("summary"), "Summary", "Reaching students before the entrance exam"),
    ...tiles([
      { value: fmt(tt.sessions), label: "Information sessions", accent: true },
      { value: fmt(tt.provinces), label: "Provinces visited" },
      { value: fmt(total), label: "Students registered" },
      { value: fmt(tt.perSession), label: "Registrations per session" },
    ]),
    ...tiles([
      { value: `${pct(r.female, total)}%`, label: `Girls (${fmt(r.female)})` },
      { value: fmt(tt.ngo), label: `Through a partner NGO${tt.ngoAnswered ? ` (${pct(tt.ngo, tt.ngoAnswered)}% of those asked)` : ""}` },
      { value: fmt(tt.added), label: `Added to exam candidates (${pct(tt.added, total)}%)`, accent: true },
      { value: fmt(total - tt.added), label: "Still to add" },
    ]),
    h3("Girls and boys"),
    total
      ? p(
          [
            t(`Female ${fmt(r.female)} (${pct(r.female, total)}%)`, { bold: true, color: ORANGE, size: 19 }),
            t("   ·   ", { color: MUTED, size: 19 }),
            t(`Male ${fmt(r.male)} (${pct(r.male, total)}%)`, { bold: true, color: NAVY, size: 19 }),
            ...(r.other ? [t(`   ·   Other / not recorded ${fmt(r.other)}`, { color: MUTED, size: 19 })] : []),
          ],
          { after: 120 },
        )
      : empty(),
    h3("Who gave the sessions"),
    ...groupTable(m.byPresenter, "Presenter"),
    h3("By province of the session"),
    ...groupTable(m.bySessionProvince, "Province"),
    ...note("Comments", texts.summary_comment),
  ];

  const s = m.sessions;
  const sum = (k: "registrations" | "girls" | "boys" | "ngo" | "added") => s.reduce((n, x) => n + x[k], 0);
  const sessions: Block[] = [
    ...chapter(num("sessions"), "Sessions held", "Every session of the cycle, in date order"),
    ...(s.length
      ? table(
          ["Date", "Session", "Presenter", "Registered", "Girls", "Boys", "NGO", "Added"],
          s.map((x) => [shortDate(x.date), { text: x.name, bold: true, sub: x.place }, x.presenter, { text: fmt(x.registrations), bold: true }, fmt(x.girls), fmt(x.boys), fmt(x.ngo), fmt(x.added)]),
          {
            foot: [`Total · ${fmt(s.length)} sessions`, fmt(sum("registrations")), fmt(sum("girls")), fmt(sum("boys")), fmt(sum("ngo")), fmt(sum("added"))],
            footSpan: 3,
            numeric: [3, 4, 5, 6, 7],
            widths: [13, 30, 17, 10, 7, 7, 7, 9],
          },
        )
      : [empty("No sessions recorded for this cycle yet.")]),
    ...(m.content.photos?.sessions?.length ? [h3("Photos of the sessions"), ...(await photos(m.content.photos.sessions))] : []),
    ...note("Comments", texts.sessions_comment),
  ];

  const registrants: Block[] = [
    ...chapter(num("registrants"), "Who registered", "Home province, school grade, age and chosen exam center"),
    h3("Home province"),
    ...(await chart(m.homeProvinces, CYAN, total)),
    h3("School grade"),
    ...(await chart(m.grades, NAVY, total)),
    h3("Age at the session"),
    ...(await chart(m.ages, ORANGE, total)),
    h3("Exam center chosen"),
    ...(await chart(m.examCenters, NAVY, total)),
    ...note("Comments", texts.registrants_comment),
  ];

  const schools: Block[] = [
    ...chapter(num("schools"), "Schools and partner NGOs", `The ${TOP_SCHOOLS} high schools with the most registrations, and NGO referrals`),
    h3("High schools"),
    ...(m.schools.length
      ? table(
          ["#", "High school", "Registrations", "Girls"],
          m.schools.map((x, i) => [{ text: String(i + 1), color: MUTED }, { text: x.name, bold: true }, fmt(x.total), `${fmt(x.girls)} (${pct(x.girls, x.total)}%)`]),
          { numeric: [2, 3], widths: [8, 52, 20, 20] },
        )
      : [empty()]),
    h3("Partner NGOs"),
    ...(tt.ngo
      ? [para(`${fmt(tt.ngo)} of the ${fmt(tt.ngoAnswered)} students asked (${pct(tt.ngo, tt.ngoAnswered)}%) registered through a partner NGO.`), ...(await chart(m.ngos, ORANGE, tt.ngo))]
      : [empty("No student registered through a partner NGO.")]),
    ...note("Comments", texts.schools_comment),
  ];

  const sectionBlocks = async (key: string, n: string, title: string, customId?: string): Promise<Block[]> => {
    switch (key) {
      case "intro":
        return [
          ...chapter(n, "Introduction", "Career guidance and information sessions"),
          ...(texts.intro?.trim() ? paras(texts.intro) : [para(summarySentence(m))]),
          ...(texts.method?.trim() ? [h3("How the sessions were organised"), ...paras(texts.method)] : []),
          ...(await photos(m.content.photos?.intro)),
        ];
      case "summary":
        return summary;
      case "sessions":
        return sessions;
      case "registrants":
        return registrants;
      case "schools":
        return schools;
      case "recommendations":
        return [
          ...chapter(n, title),
          ...lines(texts.recommendations)
            .map(
              (l, i) =>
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
            )
            .flatMap((tbl) => [tbl, p([], { after: 80 })]),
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
  const body: Block[] = [];
  for (const x of sectionList) body.push(...(await sectionBlocks(x.key, x.n, x.title, x.customId)));

  // ---- Cover + contents ----------------------------------------------------
  const logoWhite = await fetch("/brand/pn-logo-white.png").then((res) => (res.ok ? res.arrayBuffer() : null)).catch(() => null);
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
  const big = (value: string, label: string) =>
    cell([p([t(value, { bold: true, color: NAVY, size: 64 })], { align: AlignmentType.CENTER, after: 40 }), p([t(label.toUpperCase(), { color: MUTED, size: 17 })], { align: AlignmentType.CENTER, after: 0 })], {
      width: 33,
      borders: noBorders,
      fill: SOFT,
      margin: 300,
    });
  const coverPhoto = m.content.photos?.cover?.[0] ? await loadPhoto(m.content.photos.cover[0].path) : null;
  const cover: Block[] = [
    banner,
    p([], { after: coverPhoto ? 300 : 1400 }),
    ...(coverPhoto ? [p([img(coverPhoto, 620, 360)], { align: AlignmentType.CENTER, after: 300 })] : []),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...tableNoBorders, insideVertical: { style: BorderStyle.SINGLE, size: 24, color: "FFFFFF" } },
      rows: [new TableRow({ children: [big(fmt(tt.sessions), "sessions"), big(fmt(total), "students registered"), big(`${pct(r.female, total)}%`, "girls")] })],
    }),
    p([], { after: coverPhoto ? 300 : 2400 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...tableNoBorders, top: line },
      rows: [new TableRow({ children: [fact("Session dates", describeDates(m.dates) ?? "—"), fact("Prepared by", m.preparedBy), fact("Report date", m.generatedOn)] })],
    }),
  ];
  const contents: Block[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: ORANGE, space: 4 } },
      children: [new TextRun({ text: "Contents", font: FONT, size: 42, bold: true, color: NAVY })],
    }),
    ...sectionList.map((x) => p([t(`${x.n}    `, { bold: true, color: ORANGE, size: 23 }), t(x.title, { bold: true, color: NAVY, size: 23 })], { after: 120 })),
    p([], { after: 300 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableNoBorders,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell([p([t("KEY RESULTS", { bold: true, color: ORANGE, size: 19 })], { after: 60 }), p([t(summarySentence(m))], { align: AlignmentType.JUSTIFIED, after: 0 })], {
              fill: SOFT,
              borders: { ...noBorders, left: { style: BorderStyle.SINGLE, size: 24, color: NAVY } },
              margin: 120,
            }),
          ],
        }),
      ],
    }),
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
