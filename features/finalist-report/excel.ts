/**
 * Finalist report as a styled Excel workbook:
 *   Dashboard     — PN logo, title band, KPI tiles and chart cards (images)
 *   Breakdowns    — every breakdown as real numbers, with in-cell data bars
 *   Main List / Waiting List / Rejected List — filterable Excel tables of the students, every column
 * ExcelJS is loaded on demand (it's large and only needed for the export).
 */
import type { Cell, Worksheet } from "exceljs";
import type { StudentListItem } from "@/services/studentService";
import {
  BRAND,
  FULL_STUDENT_COLUMNS,
  GENDERS,
  REJECTION_REASON_COLUMN,
  VIEW_LABELS,
  analyse,
  fullStudentRow,
  kpis,
  listFor,
  sections,
  type FinalistView,
} from "./model";
import { barChartCard, genderCard } from "./charts";

const argb = (hex: string) => `FF${hex.replace("#", "").toUpperCase()}`;
const FONT = "Calibri";
const thin = (hex: string) => ({ style: "thin" as const, color: { argb: argb(hex) } });
const fill = (hex: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: argb(hex) } });

/** Dashboard grid: a narrow margin column, then 12 equal columns. */
const DASH_COLS = 12;
const COL_PX = 96; // width 13 ≈ 96 px
const ROW_PX = 20; // row height 15pt = 20 px

async function dataUrl(path: string) {
  const blob = await (await fetch(path)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function style(cell: Cell, opts: { size?: number; bold?: boolean; color?: string; italic?: boolean }) {
  cell.font = { name: FONT, size: opts.size ?? 11, bold: opts.bold, italic: opts.italic, color: { argb: argb(opts.color ?? BRAND.ink) } };
}

export type ExportMeta = { cycleLabel: string; generatedAt?: Date };

function subtitle(meta: ExportMeta, viewLabel: string, n: number) {
  const when = (meta.generatedAt ?? new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return `${meta.cycleLabel} · ${viewLabel} · ${n} students · Generated ${when}`;
}

function titleBand(ws: Worksheet, lastCol: number, title: string, sub: string, logoId: number) {
  for (let r = 1; r <= 4; r++) {
    ws.getRow(r).height = r === 1 || r === 4 ? 10 : 24;
    for (let c = 1; c <= lastCol; c++) ws.getCell(r, c).fill = fill(BRAND.navy);
  }
  // orange accent rule under the band
  ws.getRow(5).height = 4;
  for (let c = 1; c <= lastCol; c++) ws.getCell(5, c).fill = fill(BRAND.orange);

  ws.mergeCells(2, 4, 2, lastCol);
  ws.mergeCells(3, 4, 3, lastCol);
  const t = ws.getCell(2, 4);
  t.value = title;
  style(t, { size: 20, bold: true, color: "#FFFFFF" });
  t.alignment = { vertical: "middle", horizontal: "right" };
  const s = ws.getCell(3, 4);
  s.value = sub;
  style(s, { size: 11, color: "#D6E4F0" });
  s.alignment = { vertical: "middle", horizontal: "right" };
  // white PN logo on the navy band (1400×594 source)
  ws.addImage(logoId, { tl: { col: 0.25, row: 0.6 }, ext: { width: 132, height: 56 } });
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
function buildDashboard(ws: Worksheet, wb: import("exceljs").Workbook, data: StudentListItem[], view: FinalistView, meta: ExportMeta, logoId: number) {
  const r = analyse(data);
  const viewLabel = VIEW_LABELS[view];
  const last = DASH_COLS + 2; // margin col A, 12 grid cols B..M, margin col N
  ws.columns = [{ width: 2 }, ...Array.from({ length: DASH_COLS }, () => ({ width: 13 })), { width: 2 }];
  ws.views = [{ showGridLines: false }];
  ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } };
  ws.headerFooter = { oddFooter: `&L&8Passerelles numériques Cambodia · Finalists report&R&8Page &P of &N` };

  titleBand(ws, last, `Finalists Report`, subtitle(meta, viewLabel, r.total), logoId);

  // KPI tiles: 6 tiles × 2 columns, rows 7–10
  const row = 7;
  ws.getRow(row - 1).height = 12;
  const tiles = kpis(r, viewLabel);
  tiles.forEach((k, i) => {
    const c1 = 2 + i * 2;
    const c2 = c1 + 1;
    const bg = k.warning ? "#FEF3C7" : BRAND.soft;
    const accent = k.warning ? "#D97706" : BRAND.navy;
    const lines: [string, { size: number; bold?: boolean; color: string }][] = [
      [k.label.toUpperCase(), { size: 9, bold: true, color: BRAND.muted }],
      [k.value, { size: 22, bold: true, color: accent }],
      [k.detail, { size: 9, color: BRAND.muted }],
    ];
    lines.forEach(([text, f], j) => {
      ws.mergeCells(row + j, c1, row + j, c2);
      const cell = ws.getCell(row + j, c1);
      cell.value = text;
      style(cell, f);
      cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
      for (let c = c1; c <= c2; c++) {
        const cc = ws.getCell(row + j, c);
        cc.fill = fill(bg);
        cc.border = {
          top: j === 0 ? { style: "thick", color: { argb: argb(accent) } } : undefined,
          bottom: j === 2 ? thin(BRAND.line) : undefined,
          left: c === c1 ? { style: "thin", color: { argb: "FFFFFFFF" } } : undefined,
          right: c === c2 ? { style: "medium", color: { argb: "FFFFFFFF" } } : undefined,
        };
      }
    });
  });
  ws.getRow(row).height = 20;
  ws.getRow(row + 1).height = 34;
  ws.getRow(row + 2).height = 18;

  if (r.total === 0) {
    const cell = ws.getCell(row + 4, 2);
    cell.value = `No students on the ${viewLabel.toLowerCase()} yet.`;
    style(cell, { italic: true, color: BRAND.muted });
    return;
  }

  // Chart cards, two per row
  const cardW = COL_PX * 6 - 12;
  const cards = [genderCard(r, cardW), ...sections(r).map((s) => barChartCard(s, cardW))];
  let top = row + 4; // 0-based row index for images = sheet row - 1
  for (let i = 0; i < cards.length; i += 2) {
    const pair = cards.slice(i, i + 2);
    pair.forEach((img, j) => {
      const id = wb.addImage({ base64: img.dataUrl, extension: "png" });
      ws.addImage(id, { tl: { col: 1 + j * 6 + (j ? 0.12 : 0), row: top }, ext: { width: img.width, height: img.height } });
    });
    const h = Math.max(...pair.map((p) => p.height));
    top += Math.ceil(h / ROW_PX) + 1;
  }
  // make sure the rows under the images exist with the expected height
  for (let i = row + 3; i <= top + 1; i++) if (!ws.getRow(i).height) ws.getRow(i).height = 15;
}

// ---------------------------------------------------------------------------
// Breakdowns (real numbers)
// ---------------------------------------------------------------------------
function buildBreakdowns(ws: Worksheet, data: StudentListItem[], view: FinalistView, meta: ExportMeta, logoId: number) {
  const r = analyse(data);
  ws.columns = [{ width: 2 }, { width: 34 }, { width: 14 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 2 }];
  ws.views = [{ showGridLines: false }];
  ws.pageSetup = { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  titleBand(ws, 7, "Breakdowns", subtitle(meta, VIEW_LABELS[view], r.total), logoId);

  let row = 7;
  const headerRow = (labels: string[]) => {
    labels.forEach((l, i) => {
      const cell = ws.getCell(row, 2 + i);
      cell.value = l;
      style(cell, { bold: true, color: "#FFFFFF", size: 10 });
      cell.fill = fill(BRAND.navy);
      cell.alignment = { horizontal: i === 0 ? "left" : "right", vertical: "middle", indent: i === 0 ? 1 : 0 };
    });
    ws.getRow(row).height = 20;
    row++;
  };
  const sectionTitle = (title: string, description: string) => {
    const t = ws.getCell(row, 2);
    t.value = title;
    style(t, { size: 14, bold: true, color: BRAND.navy });
    row++;
    const d = ws.getCell(row, 2);
    d.value = description;
    style(d, { size: 10, italic: true, color: BRAND.muted });
    row++;
  };

  // Gender × NGO
  sectionTitle("Gender", "Split of the list, and by NGO referral");
  headerRow(["", ...GENDERS.map((g) => g.label), "Total"]);
  const gRows: [string, Record<string, number>][] = [
    ["Referred by NGO", r.genderNgo.ngo],
    ["No NGO", r.genderNgo.none],
    ["All students", r.gender],
  ];
  gRows.forEach(([label, vals], idx) => {
    const isTotal = idx === gRows.length - 1;
    const cells = [label, ...GENDERS.map((g) => vals[g.key] ?? 0), GENDERS.reduce((s, g) => s + (vals[g.key] ?? 0), 0)];
    cells.forEach((v, i) => {
      const cell = ws.getCell(row, 2 + i);
      cell.value = v;
      style(cell, { bold: isTotal || i === cells.length - 1, size: 10 });
      cell.alignment = { horizontal: i === 0 ? "left" : "right", indent: i === 0 ? 1 : 0 };
      cell.border = isTotal ? { top: { style: "medium", color: { argb: argb(BRAND.navy) } } } : { bottom: thin(BRAND.line) };
      if (isTotal) cell.fill = fill(BRAND.soft);
      if (i > 0) cell.numFmt = "#,##0";
    });
    row++;
  });
  // share row
  ["Share", ...GENDERS.map((g) => (r.total ? r.gender[g.key] / r.total : 0)), r.total ? 1 : 0].forEach((v, i) => {
    const cell = ws.getCell(row, 2 + i);
    cell.value = v;
    style(cell, { size: 10, color: BRAND.muted, italic: i === 0 });
    cell.alignment = { horizontal: i === 0 ? "left" : "right", indent: i === 0 ? 1 : 0 };
    if (i > 0) cell.numFmt = "0%";
  });
  row += 3;

  for (const s of sections(r, { ngos: 1000, provinces: 1000 })) {
    sectionTitle(s.title, s.description);
    headerRow(["Category", "Students", "Share"]);
    const first = row;
    for (const item of s.rows) {
      const label = ws.getCell(row, 2);
      label.value = item.note ? `${item.label} (${item.note})` : item.label;
      style(label, { size: 10, color: item.muted ? BRAND.muted : item.note ? BRAND.warning : BRAND.ink });
      label.alignment = { indent: 1 };
      const n = ws.getCell(row, 3);
      n.value = item.value;
      n.numFmt = "#,##0";
      style(n, { size: 10, bold: true });
      const p = ws.getCell(row, 4);
      p.value = { formula: `IF(${s.total}=0,0,C${row}/${s.total})`, result: s.total ? item.value / s.total : 0 };
      p.numFmt = "0%";
      style(p, { size: 10, color: BRAND.muted });
      for (let c = 2; c <= 4; c++) {
        ws.getCell(row, c).border = { bottom: thin(BRAND.line) };
        if ((row - first) % 2 === 1) ws.getCell(row, c).fill = fill("#F8FAFC");
      }
      row++;
    }
    // total
    const tl = ws.getCell(row, 2);
    tl.value = "Total";
    style(tl, { size: 10, bold: true });
    tl.alignment = { indent: 1 };
    const tn = ws.getCell(row, 3);
    tn.value = { formula: `SUM(C${first}:C${row - 1})`, result: s.rows.reduce((a, b) => a + b.value, 0) };
    tn.numFmt = "#,##0";
    style(tn, { size: 10, bold: true });
    const tp = ws.getCell(row, 4);
    tp.value = { formula: `IF(${s.total}=0,0,C${row}/${s.total})`, result: s.total ? 1 : 0 };
    tp.numFmt = "0%";
    style(tp, { size: 10, bold: true });
    for (let c = 2; c <= 4; c++) {
      ws.getCell(row, c).fill = fill(BRAND.soft);
      ws.getCell(row, c).border = { top: { style: "medium", color: { argb: argb(BRAND.navy) } } };
    }
    if (row > first) {
      ws.addConditionalFormatting({
        ref: `C${first}:C${row - 1}`,
        rules: [
          {
            type: "dataBar",
            priority: 1,
            minLength: 0,
            maxLength: 100,
            gradient: false,
            border: false,
            showValue: true,
            cfvo: [{ type: "num", value: 0 }, { type: "max" }],
            color: { argb: argb(BRAND.cyan) },
          } as never,
        ],
      });
    }
    row += 3;
  }
}

// ---------------------------------------------------------------------------
// Student lists
// ---------------------------------------------------------------------------
function buildList(
  ws: Worksheet,
  name: string,
  students: StudentListItem[],
  meta: ExportMeta,
  logoId: number,
  { withRejectionReason = false } = {},
) {
  type Column = { key: keyof ReturnType<typeof fullStudentRow> | "no"; header: string; width: number };
  // A running "No." first, so a printed list can be read out and ticked off.
  const columns: readonly Column[] = [
    { key: "no", header: "No.", width: 6 },
    ...FULL_STUDENT_COLUMNS,
    ...(withRejectionReason ? [REJECTION_REASON_COLUMN] : []),
  ];
  const last = columns.length;
  ws.columns = columns.map((c) => ({ width: c.width }));
  ws.views = [{ state: "frozen", ySplit: 7, showGridLines: false }];
  ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "7:7" };
  ws.headerFooter = { oddFooter: `&L&8Passerelles numériques Cambodia · ${name}&R&8Page &P of &N` };
  titleBand(ws, last, name, subtitle(meta, name, students.length), logoId);
  ws.getRow(6).height = 8;

  if (students.length === 0) {
    const cell = ws.getCell(7, 1);
    cell.value = `No students on the ${name.toLowerCase()}.`;
    style(cell, { italic: true, color: BRAND.muted });
    return;
  }

  const tableName = name.replace(/[^A-Za-z]/g, "");
  ws.addTable({
    name: tableName,
    ref: "A7",
    headerRow: true,
    totalsRow: false,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: columns.map((c) => ({ name: c.header, filterButton: true })),
    rows: students.map((s, i) => {
      const row = fullStudentRow(s);
      return columns.map((c) => (c.key === "no" ? i + 1 : (row[c.key] ?? "")));
    }),
  });
  ws.getRow(7).height = 22;
  const col = (key: string) => columns.findIndex((c) => c.key === key) + 1;
  const centered = ["no", "dob", "age", "bacII", "poorLevel"].map(col);
  const bacCol = col("bacII");
  const reasonCol = col("rejectionReason");
  for (let r = 8; r < 8 + students.length; r++) {
    ws.getRow(r).font = { name: FONT, size: 10 };
    for (const c of centered) ws.getCell(r, c).alignment = { horizontal: "center" };
    // BacII F = fail, in red like on screen.
    const bac = ws.getCell(r, bacCol);
    if (bac.value === "F") bac.font = { name: FONT, size: 10, bold: true, color: { argb: "FFDC2626" } };
    if (reasonCol > 0) ws.getCell(r, reasonCol).alignment = { wrapText: true, vertical: "top" };
  }
  ws.getRow(7).font = { name: FONT, size: 10, bold: true, color: { argb: "FFFFFFFF" } };
}

// ---------------------------------------------------------------------------
export async function downloadFinalistWorkbook(
  selected: StudentListItem[],
  waitlisted: StudentListItem[],
  view: FinalistView,
  meta: ExportMeta,
  /** Adds a Rejected List sheet (with each student's rejection reason) when given. */
  rejected?: StudentListItem[],
  /** Student lists only (Finalists page export): no Dashboard/Breakdowns report sheets. */
  { listsOnly = false }: { listsOnly?: boolean } = {},
) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Scholarship Selection Tracker";
  wb.company = "Passerelles numériques Cambodia";
  wb.title = `${listsOnly ? "Finalists" : "Finalists report"} — ${meta.cycleLabel}`;
  wb.created = meta.generatedAt ?? new Date();

  const logoId = wb.addImage({ base64: await dataUrl("/brand/pn-logo-white.png"), extension: "png" });
  const data = listFor(view, selected, waitlisted);

  if (!listsOnly) {
    buildDashboard(wb.addWorksheet("Dashboard", { properties: { tabColor: { argb: argb(BRAND.navy) } } }), wb, data, view, meta, logoId);
    buildBreakdowns(wb.addWorksheet("Breakdowns", { properties: { tabColor: { argb: argb(BRAND.cyan) } } }), data, view, meta, logoId);
  }
  buildList(wb.addWorksheet("Main List", { properties: { tabColor: { argb: argb(BRAND.orange) } } }), "Main List", selected, meta, logoId);
  buildList(wb.addWorksheet("Waiting List", { properties: { tabColor: { argb: argb(BRAND.muted) } } }), "Waiting List", waitlisted, meta, logoId);
  if (rejected) {
    buildList(wb.addWorksheet("Rejected List", { properties: { tabColor: { argb: "FFDC2626" } } }), "Rejected List", rejected, meta, logoId, {
      withRejectionReason: true,
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const date = new Date().toISOString().slice(0, 10);
  a.download = listsOnly
    ? `finalists-${slug(meta.cycleLabel)}-${date}.xlsx`
    : `finalists-report-${slug(meta.cycleLabel)}-${slug(VIEW_LABELS[view])}-${date}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

