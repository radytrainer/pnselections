/**
 * Student ID cards (Finalists → Main List → Student cards). What staff can
 * change is saved per cycle (migration 0077); everything here has a default so
 * a first visit already shows usable cards.
 */

export const SCHOOL_NAME = "Passerelles Numériques Cambodia (PNC)";

export const DEFAULT_BACK_TEXT =
  "Passerelles numériques is a French non-profit organisation, created in 2005, which enables the most underprivileged young people to access higher education and skilled employment in the promising sector of Information Technology.";

export type StudentCardSettings = {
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
