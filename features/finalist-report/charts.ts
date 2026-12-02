/**
 * Chart cards for the Excel dashboard, drawn on a canvas (2x for sharpness)
 * and returned as PNG data URLs. They match the on-screen Report tab: one
 * primary hue for magnitudes, gender as the only identity colour.
 */
import { BRAND, GENDERS, fmt, pctText, type Analysis, type Section } from "./model";

export type ChartImage = { dataUrl: string; width: number; height: number };

const SCALE = 2;
const FONT = "'Segoe UI', Calibri, system-ui, -apple-system, sans-serif";
const PAD = 20;
const ROW_H = 28;
const HEAD_H = 74;

function canvas(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = width * SCALE;
  el.height = height * SCALE;
  const ctx = el.getContext("2d");
  if (!ctx) throw new Error("Your browser can't draw charts (canvas unavailable).");
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";
  return { el, ctx };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** White card with a thin border and a navy accent on the left, plus title and description. */
function cardFrame(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, description: string) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, 10);
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = BRAND.navy;
  roundRect(ctx, 0.5, 14, 4, 34, 2);
  ctx.fill();

  ctx.fillStyle = BRAND.ink;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText(title, PAD, 26);
  ctx.fillStyle = BRAND.muted;
  ctx.font = `12px ${FONT}`;
  ctx.fillText(description, PAD, 47);
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function toImage(el: HTMLCanvasElement, width: number, height: number): ChartImage {
  return { dataUrl: el.toDataURL("image/png"), width, height };
}

/** Horizontal bar chart card for one breakdown. */
export function barChartCard(section: Section, width = 560): ChartImage {
  const rows = section.rows;
  const height = HEAD_H + Math.max(1, rows.length) * ROW_H + PAD - 6;
  const { el, ctx } = canvas(width, height);
  cardFrame(ctx, width, height, section.title, section.description);

  if (section.total === 0 || rows.length === 0) {
    ctx.fillStyle = BRAND.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText("No data yet", PAD, HEAD_H + ROW_H / 2);
    return toImage(el, width, height);
  }

  const labelW = 150;
  const valueW = 92;
  const barX = PAD + labelW + 10;
  const barW = width - barX - valueW - PAD;
  const max = Math.max(1, ...rows.map((r) => r.value));

  rows.forEach((row, i) => {
    const cy = HEAD_H + i * ROW_H + ROW_H / 2;
    // label (+ warning note)
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = row.muted ? BRAND.muted : BRAND.ink;
    const label = ellipsize(ctx, row.label, row.note ? labelW - 4 : labelW);
    ctx.fillText(label, PAD, cy);
    if (row.note) {
      const lw = ctx.measureText(label).width;
      ctx.font = `11px ${FONT}`;
      ctx.fillStyle = BRAND.warning;
      ctx.fillText(ellipsize(ctx, `· ${row.note}`, Math.max(0, labelW - lw - 4)), PAD + lw + 4, cy);
    }
    // track + bar
    ctx.fillStyle = "#F1F5F9";
    roundRect(ctx, barX, cy - 5, barW, 10, 5);
    ctx.fill();
    if (row.value > 0) {
      ctx.fillStyle = row.muted ? BRAND.mutedBar : BRAND.navy;
      roundRect(ctx, barX, cy - 5, Math.max(6, (row.value / max) * barW), 10, 5);
      ctx.fill();
    }
    // count + share, right aligned
    const share = pctText(row.value, section.total);
    ctx.font = `11px ${FONT}`;
    const shareW = ctx.measureText(share).width;
    const right = width - PAD;
    ctx.fillStyle = BRAND.muted;
    ctx.textAlign = "right";
    ctx.fillText(share, right, cy);
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = BRAND.ink;
    ctx.fillText(fmt(row.value), right - shareW - 6, cy);
    ctx.textAlign = "left";
  });
  return toImage(el, width, height);
}

/** Gender card: split bar, the three counts, and the gender × NGO referral table. */
export function genderCard(r: Analysis, width = 560): ChartImage {
  const height = 268;
  const { el, ctx } = canvas(width, height);
  cardFrame(ctx, width, height, "Gender", "Split of the list, and by NGO referral");
  const inner = width - PAD * 2;

  // split bar
  let x = PAD;
  const present = GENDERS.filter((g) => r.gender[g.key] > 0);
  present.forEach((g, i) => {
    const w = r.total > 0 ? (r.gender[g.key] / r.total) * inner : 0;
    ctx.fillStyle = g.color;
    const gap = i < present.length - 1 ? 2 : 0;
    roundRect(ctx, x, 70, Math.max(2, w - gap), 14, i === 0 || i === present.length - 1 ? 7 : 0);
    ctx.fill();
    x += w;
  });

  // three tiles
  const tileW = (inner - 16) / 3;
  GENDERS.forEach((g, i) => {
    const tx = PAD + i * (tileW + 8);
    roundRect(ctx, tx + 0.5, 100.5, tileW - 1, 58, 8);
    ctx.strokeStyle = BRAND.line;
    ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(tx + 16, 118, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BRAND.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(g.label, tx + 27, 118);
    const n = fmt(r.gender[g.key]);
    ctx.fillStyle = BRAND.ink;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(n, tx + 12, 142);
    const nw = ctx.measureText(n).width;
    ctx.fillStyle = BRAND.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(pctText(r.gender[g.key], r.total), tx + 12 + nw + 6, 143);
  });

  // gender × NGO table
  const cols = [PAD, PAD + 170, PAD + 260, PAD + 350, width - PAD];
  const head = ["", ...GENDERS.map((g) => g.label), "Total"];
  let y = 186;
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = BRAND.muted;
  head.forEach((h, i) => {
    ctx.textAlign = i === 0 ? "left" : "right";
    ctx.fillText(h, i === 0 ? cols[0] : i === 4 ? cols[4] : cols[i] + 60, y);
  });
  const rowsData: [string, Record<string, number>][] = [
    ["Referred by NGO", r.genderNgo.ngo],
    ["No NGO", r.genderNgo.none],
  ];
  rowsData.forEach(([label, row]) => {
    ctx.strokeStyle = BRAND.line;
    ctx.beginPath();
    ctx.moveTo(PAD, y + 14);
    ctx.lineTo(width - PAD, y + 14);
    ctx.stroke();
    y += 30;
    ctx.textAlign = "left";
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = BRAND.muted;
    ctx.fillText(label, cols[0], y);
    ctx.fillStyle = BRAND.ink;
    ctx.textAlign = "right";
    ctx.font = `500 13px ${FONT}`;
    GENDERS.forEach((g, i) => ctx.fillText(fmt(row[g.key] ?? 0), cols[i + 1] + 60, y));
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(fmt(GENDERS.reduce((s, g) => s + (row[g.key] ?? 0), 0)), cols[4], y);
  });
  ctx.textAlign = "left";
  return toImage(el, width, height);
}
