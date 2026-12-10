/**
 * Student ID cards (Finalists → Main List → Student cards). What staff can
 * change is saved per cycle (migration 0077); everything here has a default so
 * a first visit already shows usable cards.
 */

export const SCHOOL_NAME = "Passerelles Numériques Cambodia (PNC)";

export const DEFAULT_BACK_TEXT =
  "Passerelles numériques is a French non-profit organisation, created in 2005, which enables the most underprivileged young people to access higher education and skilled employment in the promising sector of Information Technology.";

export const CARD_TEMPLATES = [
  { id: "original", name: "PN Original", hint: "Our usual card: white, round photo, circuit lines" },
  { id: "circuit", name: "Circuit", hint: "Navy header with circuit lines, round photo" },
  { id: "classic", name: "Classic", hint: "White top, navy band, passport-style photo" },
  { id: "hex", name: "Hex Tech", hint: "Hexagon photo, dot grid, terminal-style ID" },
  { id: "minimal", name: "Minimal", hint: "Clean white, big photo, thin brand stripe" },
  { id: "portrait", name: "Portrait", hint: "Full-width photo with the name on it" },
  { id: "angled", name: "Angled", hint: "Diagonal navy, orange and cyan bands" },
] as const;

export type CardTemplate = (typeof CARD_TEMPLATES)[number]["id"];

export function isCardTemplate(v: unknown): v is CardTemplate {
  return CARD_TEMPLATES.some((t) => t.id === v);
}

export type CardSizeId = "pnc" | "badge" | "cr80" | "custom";

export type CardSize = { id: CardSizeId; name: string; w: number; h: number; landscape: boolean; cols: number; rows: number };

/**
 * Card sizes in millimetres, with how they sit on an A4 sheet. "pnc" is the
 * size PNC's badge holders take (the default); "badge" fits a
 * standard 3 × 4 inch vertical badge holder; "cr80" is the bank-card size;
 * "custom" takes the width and height staff enter.
 */
export const CARD_SIZES: CardSize[] = [
  { id: "pnc", name: "PNC card (7.3 × 10.22 cm)", w: 73, h: 102.2, landscape: false, cols: 2, rows: 2 },
  { id: "badge", name: "Badge holder (3 × 4 in)", w: 76, h: 102, landscape: false, cols: 2, rows: 2 },
  { id: "cr80", name: "ID card (54 × 85.6 mm)", w: 54, h: 85.6, landscape: true, cols: 4, rows: 2 },
  { id: "custom", name: "Custom size", w: 74, h: 93, landscape: false, cols: 2, rows: 2 },
];

export const CUSTOM_LIMITS = { min: 40, maxW: 130, maxH: 180 };

/** Units for entering a custom size; values are always stored in millimetres. px are CSS pixels (96 per inch). */
export const SIZE_UNITS = [
  { id: "mm", label: "mm", perUnit: 1, decimals: 1, step: 0.5 },
  { id: "cm", label: "cm", perUnit: 10, decimals: 2, step: 0.1 },
  { id: "in", label: "inch", perUnit: 25.4, decimals: 2, step: 0.05 },
  { id: "px", label: "px", perUnit: 25.4 / 96, decimals: 0, step: 1 },
] as const;

export type SizeUnit = (typeof SIZE_UNITS)[number]["id"];

export function sizeUnit(id: unknown) {
  return SIZE_UNITS.find((u) => u.id === id) ?? SIZE_UNITS[0];
}

/** Millimetres shown in a unit, rounded for display. */
export function fromMm(mm: number, unit: SizeUnit): string {
  const u = sizeUnit(unit);
  return String(Number((mm / u.perUnit).toFixed(u.decimals)));
}

export function toMm(value: number, unit: SizeUnit): number {
  return Math.round(value * sizeUnit(unit).perUnit * 100) / 100;
}

/** Best fit on A4 (8 mm margins, 6 mm gaps): the orientation that holds more cards. */
function layoutFor(w: number, h: number) {
  const fit = (pw: number, ph: number) => ({
    cols: Math.max(1, Math.floor((pw - 16 + 6) / (w + 6))),
    rows: Math.max(1, Math.floor((ph - 16 + 6) / (h + 6))),
  });
  const land = fit(297, 210);
  const port = fit(210, 297);
  return land.cols * land.rows > port.cols * port.rows ? { landscape: true, ...land } : { landscape: false, ...port };
}

function clampMm(v: unknown, fallback: number, max: number) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(CUSTOM_LIMITS.min, Math.round(n * 10) / 10)) : fallback;
}

/** The size to print with, from the saved settings. */
export function resolveSize(s: { size?: unknown; customW?: unknown; customH?: unknown }): CardSize {
  const preset = CARD_SIZES.find((z) => z.id === s.size) ?? CARD_SIZES[0]!;
  if (preset.id !== "custom") return preset;
  const w = clampMm(s.customW, preset.w, CUSTOM_LIMITS.maxW);
  const h = clampMm(s.customH, preset.h, CUSTOM_LIMITS.maxH);
  return { ...preset, w, h, ...layoutFor(w, h) };
}

export type StudentCardSettings = {
  /** Printed size; default PNC's own 7.3 × 10.22 cm card. */
  size?: CardSizeId;
  /** Millimetres, for the custom size. */
  customW?: number;
  customH?: number;
  /** Unit the custom size is entered in (stored in mm either way). */
  customUnit?: SizeUnit;
  /** Card design; default "circuit". */
  template?: CardTemplate;
  /** Free text shown as "GENERATION" and used as the ID prefix, e.g. PNC2027. */
  label?: string;
  backText?: string;
  /** yyyy-mm-dd */
  issued?: string;
  /** yyyy-mm-dd */
  expires?: string;
  signerTitle?: string;
  signerName?: string;
  /** Uploaded signature/stamp image (report photo URL path); empty = space to sign by hand. */
  signatureImage?: string;
};

export type ResolvedCardSettings = Required<Omit<StudentCardSettings, "signatureImage">> & { signatureImage: string };

export function defaultLabel(): string {
  return `PNC${new Date().getFullYear() + 1}`;
}

export function resolveSettings(s: StudentCardSettings): ResolvedCardSettings {
  return {
    template: isCardTemplate(s.template) ? s.template : "original",
    size: resolveSize(s).id,
    customW: resolveSize({ ...s, size: "custom" }).w,
    customH: resolveSize({ ...s, size: "custom" }).h,
    customUnit: sizeUnit(s.customUnit).id,
    label: (s.label ?? "").trim() || defaultLabel(),
    backText: s.backText ?? DEFAULT_BACK_TEXT,
    issued: s.issued ?? "",
    expires: s.expires ?? "",
    signerTitle: s.signerTitle ?? "Education Manager",
    signerName: s.signerName ?? "",
    signatureImage: s.signatureImage ?? "",
  };
}

/** PNC2027 + 5 → "PNC2027_005". */
export function cardId(label: string, seq: number): string {
  return `${label.trim().replace(/\s+/g, "")}_${String(seq).padStart(3, "0")}`;
}

/** What the QR code holds: plain text, the ID and the school name only. */
export function qrText(id: string): string {
  return `${id}\n${SCHOOL_NAME}`;
}

/** "2027-12-31" → "31/12/2027"; empty stays empty. */
export function cardDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export const LABEL_PATTERN = /^[A-Za-z0-9 _-]{1,40}$/;
