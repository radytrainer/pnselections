/* eslint-disable @next/next/no-img-element -- print sheets need plain <img> so they load before printing */
import { Fragment } from "react";
import type { ResolvedCardSettings } from "@/features/student-cards/content";
import { cardDate } from "@/features/student-cards/content";

/**
 * Student ID card, CR80 size (54 × 85.6 mm), portrait. Drawn at 8 px per mm
 * (432 × 685 px) and scaled to real millimetres, so print and screen match.
 */

export type CardData = {
  id: string;
  /** e.g. PNC2027_005 */
  cardId: string;
  name: string;
  photoUrl: string | null;
  qr: string | null;
};

const SCALE = 96 / 25.4 / 8; // CSS px per mm ÷ design px per mm

export const CARD_CSS = `
.sc-box { width: 54mm; height: 85.6mm; overflow: hidden; position: relative; }
.sc-box.sc-round { border-radius: 3mm; box-shadow: 0 1px 6px rgba(15, 39, 68, 0.18); }
.sc { width: 432px; height: 685px; transform: scale(${SCALE}); transform-origin: 0 0; position: relative; overflow: hidden;
  background: #fff; font-family: var(--font-geist-sans), system-ui, sans-serif; color: #0F2744; display: flex; flex-direction: column; }
.sc, .sc * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sc-mono { font-family: var(--font-geist-mono), ui-monospace, monospace; }
.sc-cap { font-size: 11px; font-weight: 600; letter-spacing: 0.18em; color: #4A6382; }
.sc-head { position: relative; height: 212px; background: #00427A; padding: 28px 28px 0; display: flex; justify-content: space-between; align-items: flex-start; overflow: hidden; }
.sc-circuits { position: absolute; inset: 0; opacity: 0.55; }
.sc-gen { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; max-width: 220px; }
.sc-gen span:first-child { font-size: 11px; font-weight: 600; letter-spacing: 0.22em; color: #9FD8F5; }
.sc-gen span:last-child { font-size: 30px; font-weight: 800; letter-spacing: 0.02em; color: #fff; line-height: 1.05; text-align: right; overflow-wrap: anywhere; }
.sc-orange { height: 6px; background: #F28C28; flex: none; }
.sc-photo { position: absolute; top: 132px; left: 108px; width: 216px; height: 216px; border-radius: 50%; background: #fff; padding: 7px;
  box-shadow: 0 0 0 3px #1BA1E2, 0 10px 24px rgba(0, 40, 80, 0.18); }
.sc-photo > * { width: 100%; height: 100%; border-radius: 50%; display: block; object-fit: cover; }
.sc-initials { background: #E3EEF8; color: #00427A; display: flex !important; align-items: center; justify-content: center; font-size: 64px; font-weight: 700; letter-spacing: 0.04em; }
.sc-body { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 160px 28px 0; gap: 14px; min-height: 0; }
.sc-name { margin: 0; font-weight: 800; letter-spacing: 0.04em; color: #00427A; text-align: center; line-height: 1.1; text-transform: uppercase; overflow-wrap: anywhere; }
.sc-pill { display: inline-block; background: #F28C28; color: #fff; font-size: 13px; font-weight: 700; letter-spacing: 0.28em; padding: 6px 16px 6px 20px; border-radius: 999px; }
.sc-idbox { margin-top: auto; margin-bottom: 18px; width: 100%; border: 1px solid #CFE0EF; border-radius: 12px; background: #F4F8FC; padding: 10px 16px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sc-idbox .sc-mono { font-size: 24px; font-weight: 600; color: #00427A; letter-spacing: 0.02em; white-space: nowrap; }
.sc-cyan { height: 4px; background: #1BA1E2; flex: none; }
.sc-foot { height: 46px; flex: none; background: #00427A; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; color: #fff; }
.sc-bhead { height: 72px; flex: none; background: #00427A; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; }
.sc-bhead span { font-size: 11px; font-weight: 600; letter-spacing: 0.22em; color: #9FD8F5; }
.sc-bbody { flex: 1; padding: 22px 24px 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-height: 0; }
.sc-text { margin: 0; font-size: 14px; line-height: 1.5; color: #1E3550; white-space: pre-line; overflow: hidden; }
.sc-row { display: flex; gap: 16px; align-items: stretch; }
.sc-qr { flex: 0 0 138px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.sc-qr img, .sc-qr div { width: 132px; height: 132px; border: 1px solid #CFE0EF; border-radius: 10px; background: #fff; padding: 4px; }
.sc-qr span { font-size: 10px; color: #4A6382; text-align: center; line-height: 1.3; }
.sc-sign { flex: 1; min-width: 0; border: 1.5px dashed #9DB8D3; border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
.sc-sign img { position: absolute; left: 10px; right: 10px; top: 24px; bottom: 44px; width: calc(100% - 20px); height: calc(100% - 68px); object-fit: contain; }
.sc-signer { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
.sc-signer span:first-child { font-size: 12px; color: #4A6382; }
.sc-signer span:last-child { font-size: 16px; font-weight: 700; color: #00427A; letter-spacing: 0.04em; text-transform: uppercase; }
.sc-dates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.sc-date { border-radius: 10px; padding: 8px 12px; background: #F4F8FC; border: 1px solid #CFE0EF; }
.sc-date.exp { background: #FFF4EA; border-color: #F7CFA6; }
.sc-date.exp .sc-cap { color: #9A4F08; }
.sc-date .sc-mono { font-size: 17px; font-weight: 600; color: #00427A; min-height: 24px; }
.sc-idrow { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid #E2EAF2; padding-top: 10px; }
.sc-idrow .sc-mono { font-size: 15px; font-weight: 600; color: #00427A; }
`;

function Circuits() {
  return (
    <svg aria-hidden="true" width="432" height="212" viewBox="0 0 432 212" className="sc-circuits">
      <g fill="none" stroke="#1BA1E2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M432 34 H360 L340 54 H300" />
        <path d="M432 70 H380 L364 86 V128 L344 148 H290" />
        <path d="M432 112 H402 L392 122 V190 L376 206" />
        <path d="M0 176 H46 L64 158 H118" />
        <path d="M0 198 H86 L98 186 H150" />
      </g>
      <g fill="#1BA1E2">
        <circle cx="300" cy="54" r="4" />
        <circle cx="290" cy="148" r="4" />
        <circle cx="376" cy="206" r="4" />
        <circle cx="118" cy="158" r="4" />
        <circle cx="150" cy="186" r="4" />
      </g>
      <g fill="none" stroke="#F28C28" strokeWidth="1.6">
        <circle cx="340" cy="54" r="3" />
        <circle cx="364" cy="86" r="3" />
      </g>
    </svg>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Long names get a smaller size so they fit on two lines at most. */
function nameSize(name: string) {
  const n = name.length;
  return n <= 16 ? 34 : n <= 22 ? 30 : n <= 30 ? 26 : 22;
}

function Footer() {
  return (
    <>
      <div className="sc-cyan" />
      <div className="sc-foot">Passerelles Numériques Cambodia</div>
    </>
  );
}

export function CardFront({ card, label, rounded }: { card: CardData; label: string; rounded?: boolean }) {
  return (
    <div className={`sc-box${rounded ? " sc-round" : ""}`}>
      <div className="sc">
        <div className="sc-head">
          <Circuits />
          <img src="/brand/pn-logo-white.png" alt="Passerelles Numériques" style={{ position: "relative", height: 54, width: "auto" }} />
          <div className="sc-gen">
            <span>GENERATION</span>
            <span>{label}</span>
          </div>
        </div>
        <div className="sc-orange" />
        <div className="sc-photo">
          {card.photoUrl ? <img src={card.photoUrl} alt="" /> : <div className="sc-initials">{initials(card.name)}</div>}
        </div>
        <div className="sc-body">
          <h2 className="sc-name" style={{ fontSize: nameSize(card.name) }}>
            {card.name}
          </h2>
          <span className="sc-pill">STUDENT</span>
          <div className="sc-idbox">
            <span className="sc-cap">ID NO.</span>
            <span className="sc-mono">{card.cardId}</span>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

export function CardBack({
  card,
  settings,
  signatureUrl,
  rounded,
}: {
  card: CardData;
  settings: ResolvedCardSettings;
  signatureUrl: string | null;
  rounded?: boolean;
}) {
  return (
    <div className={`sc-box${rounded ? " sc-round" : ""}`}>
      <div className="sc">
        <div className="sc-bhead">
          <img src="/brand/pn-logo-white.png" alt="Passerelles Numériques" style={{ height: 38, width: "auto" }} />
          <span>STUDENT CARD</span>
        </div>
        <div className="sc-orange" />
        <div className="sc-bbody">
          <p className="sc-text">{settings.backText}</p>
          <div className="sc-row">
            <div className="sc-qr">
              {card.qr ? <img src={card.qr} alt="QR code: card ID and school name" /> : <div />}
              <span>Scan: ID + school</span>
            </div>
            <div className="sc-sign">
              <span className="sc-cap" style={{ fontSize: 10, letterSpacing: "0.16em", color: "#6A7F98" }}>
                SIGNATURE &amp; STAMP
              </span>
              {signatureUrl && <img src={signatureUrl} alt="" />}
              <div className="sc-signer">
                <span>{settings.signerTitle}</span>
                <span>{settings.signerName}</span>
              </div>
            </div>
          </div>
          <div className="sc-dates">
            <div className="sc-date">
              <div className="sc-cap" style={{ fontSize: 10, letterSpacing: "0.16em" }}>ISSUED</div>
              <div className="sc-mono">{cardDate(settings.issued)}</div>
            </div>
            <div className="sc-date exp">
              <div className="sc-cap" style={{ fontSize: 10, letterSpacing: "0.16em" }}>EXPIRES</div>
              <div className="sc-mono">{cardDate(settings.expires)}</div>
            </div>
          </div>
          <div className="sc-idrow">
            <span className="sc-cap">ID NO.</span>
            <span className="sc-mono">{card.cardId}</span>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

/* ---------- A4 print sheets: 8 cards (4 × 2), cut marks, mirrored backs ---------- */

const COLS = 4;
const ROWS = 2;
export const PER_SHEET = COLS * ROWS;

export const SHEET_CSS = `
.sc-sheet { width: 297mm; height: 210mm; background: #fff; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.sc-sheet-label { position: absolute; top: 5mm; left: 8mm; font: 600 8pt system-ui, sans-serif; color: #64748b; }
.sc-grid { display: grid; grid-template-columns: repeat(${COLS}, 54mm); grid-template-rows: repeat(${ROWS}, 85.6mm); gap: 6mm; }
.sc-cell { position: relative; width: 54mm; height: 85.6mm; }
.sc-mark { position: absolute; background: #94a3b8; }
.sc-mark.h { height: 0.2mm; width: 2.4mm; }
.sc-mark.v { width: 0.2mm; height: 2.4mm; }
@media screen { .sc-sheet { box-shadow: 0 1px 8px rgba(15, 39, 68, 0.15); } }
@media print {
  @page { size: A4 landscape; margin: 0; }
  html, body { background: #fff !important; }
  .no-print { display: none !important; }
  .sc-sheet { break-after: page; box-shadow: none; }
  .sc-sheet.sc-last { break-after: auto; }
}
`;

/** Little lines just outside each corner, to cut along. */
function CutMarks() {
  const o = "-3mm";
  return (
    <>
      {/* top-left */}
      <i className="sc-mark h" style={{ top: 0, left: o }} />
      <i className="sc-mark v" style={{ left: 0, top: o }} />
      {/* top-right */}
      <i className="sc-mark h" style={{ top: 0, right: o }} />
      <i className="sc-mark v" style={{ right: 0, top: o }} />
      {/* bottom-left */}
      <i className="sc-mark h" style={{ bottom: 0, left: o }} />
      <i className="sc-mark v" style={{ left: 0, bottom: o }} />
      {/* bottom-right */}
      <i className="sc-mark h" style={{ bottom: 0, right: o }} />
      <i className="sc-mark v" style={{ right: 0, bottom: o }} />
    </>
  );
}

export function CardSheets({
  cards,
  label,
  settings,
  signatureUrl,
}: {
  cards: CardData[];
  label: string;
  settings: ResolvedCardSettings;
  signatureUrl: string | null;
}) {
  const sheets: CardData[][] = [];
  for (let i = 0; i < cards.length; i += PER_SHEET) sheets.push(cards.slice(i, i + PER_SHEET));
  const total = sheets.length;

  return (
    <>
      {sheets.map((sheet, si) => {
        // Backs: each row reversed, so after a double-sided print (flip on the
        // short edge) every back lands behind its own front.
        const backs: (CardData | null)[] = [];
        for (let r = 0; r < ROWS; r++) {
          for (let c = COLS - 1; c >= 0; c--) backs.push(sheet[r * COLS + c] ?? null);
        }
        return (
          <Fragment key={si}>
            <div className="sc-sheet">
              <span className="sc-sheet-label">
                Sheet {si + 1} of {total} · FRONT
              </span>
              <div className="sc-grid">
                {Array.from({ length: PER_SHEET }, (_, i) => (
                  <div key={i} className="sc-cell">
                    {sheet[i] && (
                      <>
                        <CardFront card={sheet[i]!} label={label} />
                        <CutMarks />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className={`sc-sheet${si === total - 1 ? " sc-last" : ""}`}>
              <span className="sc-sheet-label">
                Sheet {si + 1} of {total} · BACK
              </span>
              <div className="sc-grid">
                {backs.map((card, i) => (
                  <div key={i} className="sc-cell">
                    {card && (
                      <>
                        <CardBack card={card} settings={settings} signatureUrl={signatureUrl} />
                        <CutMarks />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Fragment>
        );
      })}
    </>
  );
}
