/* eslint-disable @next/next/no-img-element -- print sheets need plain <img> so they load before printing */
import { Fragment, type CSSProperties } from "react";
import type { CardSize, CardTemplate, ResolvedCardSettings } from "@/features/student-cards/content";
import { resolveSize } from "@/features/student-cards/content";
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

/**
 * Every design is drawn 685 px tall; the width follows the card's shape
 * (432 px for the ID-card size, 510 px for the badge size). The drawing is
 * then scaled to the real millimetres. The values are CSS variables set by
 * cardSizeVars() on a parent, so the same markup serves every size.
 */
const DESIGN_H = 685;
const PX_PER_MM = 96 / 25.4;

export function cardSizeVars(size: CardSize): CSSProperties {
  return {
    "--cw": `${size.w}mm`,
    "--ch": `${size.h}mm`,
    "--cpx": `${Math.round((DESIGN_H * size.w) / size.h)}px`,
    "--cscale": String((size.h * PX_PER_MM) / DESIGN_H),
  } as CSSProperties;
}

export const CARD_CSS = `
.sc-box { width: var(--cw, 73mm); height: var(--ch, 102.2mm); overflow: hidden; position: relative; }
.sc-box.sc-round { border-radius: 3mm; box-shadow: 0 1px 6px rgba(15, 39, 68, 0.18); }
.sc { width: var(--cpx, 489px); height: 685px; transform: scale(var(--cscale, 0.5639)); transform-origin: 0 0; position: relative; overflow: hidden;
  background: #fff; font-family: var(--font-geist-sans), system-ui, sans-serif; color: #0F2744; display: flex; flex-direction: column; }
.sc, .sc * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sc-mono { font-family: var(--font-geist-mono), ui-monospace, monospace; }
.sc-cap { font-size: 11px; font-weight: 600; letter-spacing: 0.18em; color: #4A6382; }
.sc-head { position: relative; height: 212px; background: #00427A; padding: 28px 28px 0; display: flex; justify-content: space-between; align-items: flex-start; overflow: hidden; }
.sc-circuits { position: absolute; top: 0; left: 0; right: 0; opacity: 0.55; }
.sc-gen { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; max-width: 220px; }
.sc-gen span:first-child { font-size: 11px; font-weight: 600; letter-spacing: 0.22em; color: #9FD8F5; }
.sc-gen span:last-child { font-size: 30px; font-weight: 800; letter-spacing: 0.02em; color: #fff; line-height: 1.05; text-align: right; overflow-wrap: anywhere; }
.sc-orange { height: 6px; background: #F28C28; flex: none; }
.sc-photo { position: absolute; top: 122px; left: 50%; margin-left: -132px; width: 264px; height: 264px; border-radius: 50%; background: #fff; padding: 7px;
  box-shadow: 0 0 0 3px #1BA1E2, 0 10px 24px rgba(0, 40, 80, 0.18); }
.sc-photo > * { border-radius: 50%; }
.sc-initials { background: #E3EEF8; color: #00427A; display: flex !important; align-items: center; justify-content: center; font-size: 64px; font-weight: 700; letter-spacing: 0.04em; }
.sc-body { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 190px 28px 0; gap: 14px; min-height: 0; }
.sc-name { margin: 0; font-weight: 800; letter-spacing: 0.04em; color: #00427A; text-align: center; line-height: 1.1; text-transform: uppercase; overflow-wrap: anywhere; }
.sc-pill { display: inline-block; background: #F28C28; color: #fff; font-size: 13px; font-weight: 700; letter-spacing: 0.28em; padding: 6px 16px 6px 20px; border-radius: 999px; }
.sc-idbox { margin-top: auto; margin-bottom: 18px; width: 100%; border: 1px solid #CFE0EF; border-radius: 12px; background: #F4F8FC; padding: 12px 16px; display: flex; align-items: baseline; justify-content: center; gap: 10px; }
.sc-idbox .sc-mono { font-size: 26px; font-weight: 600; color: #00427A; letter-spacing: 0.02em; white-space: nowrap; }
/* "ID NB: PNC2027_001": label and number the same size, as on PNC's own cards. */
.sc-idl { font-size: 24px; font-weight: 600; color: #00427A; letter-spacing: 0.02em; white-space: nowrap; }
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
.sc-sign { flex: 1; min-width: 0; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
.sc-sign img { position: absolute; left: 10px; right: 10px; top: 24px; bottom: 44px; width: calc(100% - 20px); height: calc(100% - 68px); object-fit: contain; }
.sc-signer { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
.sc-signer span:first-child { font-size: 12px; color: #4A6382; }
.sc-signer span:last-child { font-size: 16px; font-weight: 700; color: #00427A; letter-spacing: 0.04em; text-transform: uppercase; }
.sc-dates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.sc-date { border-radius: 10px; padding: 8px 12px; background: #F4F8FC; border: 1px solid #CFE0EF; }
.sc-date.exp { background: #FFF4EA; border-color: #F7CFA6; }
.sc-date.exp .sc-cap { color: #9A4F08; }
.sc-date .sc-mono { font-size: 17px; font-weight: 600; color: #00427A; min-height: 24px; }
.sc-idrow { display: flex; align-items: baseline; justify-content: center; gap: 10px; border-top: 1px solid #E2EAF2; padding-top: 10px; }
.sc-idrow .sc-mono { font-size: 22px; font-weight: 600; color: #00427A; }
.sc-idrow .sc-idl { font-size: 22px; }
.sc-ph { width: 100%; height: 100%; display: block; object-fit: cover; object-position: 50% 15%; }
.sc-photo .sc-ph { object-position: 50% 0%; }
.sc-ph.sc-initials { display: flex !important; }

/* PN Original: the card PNC already uses */
.t-original { align-items: center; }
.or-art { position: absolute; pointer-events: none; }
.or-head { position: relative; width: 100%; display: flex; align-items: center; gap: 22px; padding: 40px 110px 0 36px; }
.or-head img { width: 90px; height: 90px; flex: none; }
.or-head b { font-size: 40px; font-weight: 800; color: #1F4E79; letter-spacing: 0.01em; white-space: nowrap; }
.or-photo { position: relative; margin-top: 34px; width: 246px; height: 246px; flex: none; border-radius: 50%; border: 5px solid #3A8DD4; overflow: hidden; background: #E3EEF8; }
.or-photo .sc-ph { object-position: 50% 0%; }
.t-original .sc-name { position: relative; margin-top: 30px; padding: 0 40px; color: #1F3A5F; text-transform: none; letter-spacing: 0.01em; font-weight: 700; }
.or-role, .or-id { position: relative; font-size: 24px; font-weight: 500; color: #1E293B; letter-spacing: 0.03em; }
.or-role { margin-top: 18px; }
.or-id { margin-top: 12px; }

/* Classic: editorial, passport photo on an offset navy frame */
.t-classic { align-items: center; }
.cl-mark { position: absolute; right: -70px; bottom: 70px; width: 300px; height: 300px; opacity: 0.05; }
.cl-band-bg { position: absolute; left: 0; right: 0; top: 196px; height: 150px; background: #F2F7FC; border-top: 1px solid #E2EAF2; border-bottom: 1px solid #E2EAF2; }
.cl-head { position: relative; width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 28px 30px 0; }
.cl-head img { height: 56px; width: auto; }
.cl-gen { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.cl-gen span { font-size: 11px; font-weight: 700; letter-spacing: 0.24em; color: #4A6382; }
.cl-gen b { font-size: 28px; font-weight: 800; color: #00427A; letter-spacing: 0.01em; line-height: 1.05; }
.cl-photo { position: relative; margin-top: 30px; width: 214px; height: 256px; flex: none; }
.cl-photo::before { content: ""; position: absolute; left: 14px; top: 14px; right: -14px; bottom: -14px; background: #00427A; border-radius: 14px; }
.cl-photo::after { content: ""; position: absolute; left: -12px; top: -12px; width: 70px; height: 70px; border-left: 6px solid #F28C28; border-top: 6px solid #F28C28; border-top-left-radius: 18px; }
.cl-pic { position: relative; width: 100%; height: 100%; border-radius: 12px; overflow: hidden; background: #E3EEF8; box-shadow: 0 8px 20px rgba(0, 40, 80, 0.18); }
.t-classic .sc-name { position: relative; margin-top: 34px; padding: 0 30px; }
.cl-rule { position: relative; width: 56px; height: 4px; border-radius: 2px; background: #F28C28; margin-top: 10px; flex: none; }
.cl-role { position: relative; margin-top: 10px; font-size: 13px; font-weight: 700; letter-spacing: 0.34em; color: #4A6382; }
.cl-body { position: relative; flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; padding: 0 30px; min-height: 0; }
.cl-foot { position: relative; width: 100%; height: 54px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; color: #fff;
  background: repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0 2px, transparent 2px 9px), #00427A; border-top: 4px solid #1BA1E2; }

/* Hex Tech */
.t-hex { align-items: center; }
.hx-dots { position: absolute; left: 0; right: 0; top: 0; height: 360px; opacity: 0.5;
  background-image: radial-gradient(#1BA1E2 1.7px, transparent 2px); background-size: 18px 18px;
  -webkit-mask-image: linear-gradient(to bottom, #000 35%, transparent); mask-image: linear-gradient(to bottom, #000 35%, transparent); }
.hx-head { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 26px 28px 0; position: relative; }
.hx-head img { height: 46px; width: auto; }
.hx-gen { display: flex; align-items: center; gap: 8px; background: #00427A; border-radius: 999px; padding: 6px 14px 6px 12px; }
.hx-gen span { font-size: 10px; font-weight: 700; letter-spacing: 0.18em; color: #9FD8F5; }
.hx-gen b { font-size: 18px; font-weight: 800; color: #fff; letter-spacing: 0.02em; }
.hx-photo { position: relative; margin-top: 14px; width: 270px; height: 312px; flex: none; }
.hx-hex { position: absolute; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
.hx-photo .hx-ring { inset: 0; background: #00427A; }
.hx-photo .hx-inner { inset: 8px; background: #E3EEF8; overflow: hidden; }
.hx-photo .hx-acc { width: 46px; height: 53px; right: -8px; bottom: 18px; background: #F28C28; }
.hx-photo .hx-acc2 { width: 26px; height: 30px; left: -4px; top: 30px; background: #1BA1E2; }
.t-hex .sc-name { margin-top: 20px; padding: 0 28px; }
.hx-role { margin-top: 10px; display: flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 700; letter-spacing: 0.32em; color: #00427A; }
.hx-role i { width: 8px; height: 8px; background: #1BA1E2; display: block; }
.hx-role i:last-child { background: #F28C28; }
.hx-term { margin: auto 28px 0; width: calc(100% - 56px); background: #0F2744; border-radius: 10px; padding: 12px 16px; display: flex; align-items: center; gap: 10px;
  font-size: 22px; font-weight: 600; color: #fff; }
.hx-term .p { color: #1BA1E2; }
.hx-term .k { color: #9FD8F5; font-family: var(--font-geist-sans), system-ui, sans-serif; letter-spacing: 0.02em; }
.hx-term .c { width: 12px; height: 24px; background: #F28C28; margin-left: auto; }
.hx-foot { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 16px 28px 22px; font-size: 12px; font-weight: 600; color: #00427A; letter-spacing: 0.04em; }
.hx-sq { display: flex; gap: 5px; }
.hx-sq i { width: 10px; height: 10px; display: block; background: #00427A; }
.hx-sq i:nth-child(2) { background: #F28C28; }
.hx-sq i:nth-child(3) { background: #1BA1E2; }

/* Portrait */
.pt-photo { position: relative; height: 480px; flex: none; background: #E3EEF8; overflow: hidden; }
.pt-photo .sc-initials { font-size: 120px; }
.pt-shade { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0, 46, 85, 0) 42%, rgba(0, 46, 85, 0.92) 100%); }
.pt-logo { position: absolute; top: 22px; left: 22px; background: rgba(0, 66, 122, 0.92); border-radius: 12px; padding: 10px 14px; }
.pt-logo img { height: 36px; width: auto; display: block; }
.pt-gen { position: absolute; top: 26px; right: 22px; background: #F28C28; color: #fff; border-radius: 999px; padding: 6px 14px; font-size: 18px; font-weight: 800; letter-spacing: 0.02em; }
.pt-who { position: absolute; left: 28px; right: 28px; bottom: 24px; display: flex; flex-direction: column; gap: 6px; }
.t-portrait .sc-name { color: #fff; text-align: left; }
.pt-who span { font-size: 13px; font-weight: 700; letter-spacing: 0.32em; color: #9FD8F5; }
.pt-line { height: 6px; flex: none; background: linear-gradient(90deg, #1BA1E2 0 70%, #F28C28 70%); }
.pt-info { flex: 1; display: grid; grid-template-columns: 1fr 1px auto; align-items: center; gap: 18px; padding: 0 28px; }
.pt-info > div { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pt-info > div.pt-id { flex-direction: row; align-items: baseline; gap: 8px; }
.pt-info .sc-idl { font-size: 22px; }
.pt-info hr { width: 1px; height: 52px; border: 0; background: #E2EAF2; margin: 0; }
.pt-info .sc-mono { font-size: 22px; font-weight: 600; color: #00427A; white-space: nowrap; }
.pt-info b { font-size: 20px; font-weight: 800; color: #00427A; }

/* Minimal */
.t-minimal { padding-bottom: 24px; }
.mn-bar { height: 10px; flex: none; background: linear-gradient(90deg, #00427A 0 68%, #F28C28 68% 84%, #1BA1E2 84%); }
.mn-head { display: flex; justify-content: space-between; align-items: center; padding: 24px 28px 0; }
.mn-head img { height: 44px; width: auto; }
.mn-gen { display: flex; flex-direction: column; align-items: flex-end; }
.mn-gen span { font-size: 10px; font-weight: 600; letter-spacing: 0.2em; color: #4A6382; }
.mn-gen b { font-size: 22px; font-weight: 800; color: #00427A; }
.mn-photo { margin: 22px auto 0; width: 280px; height: 328px; flex: none; border-radius: 18px; overflow: hidden; background: #E3EEF8; box-shadow: 0 0 0 1px #E2EAF2; }
.mn-info { padding: 20px 28px 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.t-minimal .sc-name { text-align: center; }
.mn-role { font-size: 15px; font-weight: 600; color: #F28C28; letter-spacing: 0.04em; }
.mn-id { margin: auto 28px 0; display: flex; justify-content: center; gap: 10px; align-items: baseline; border-top: 1px solid #E2EAF2; padding-top: 14px; }
.mn-id .sc-mono { font-size: 26px; font-weight: 600; color: #00427A; }
.mn-foot { margin: 14px 28px 0; display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; color: #4A6382; letter-spacing: 0.04em; }
.mn-foot i { width: 8px; height: 8px; border-radius: 50%; background: #1BA1E2; }

/* Angled */
.t-angled { align-items: center; }
.an-layer { position: absolute; left: 0; right: 0; top: 0; clip-path: polygon(0 0, 100% 0, 100% 72%, 0 100%); }
.an-head { width: 100%; display: flex; justify-content: space-between; align-items: flex-start; padding: 28px 28px 0; position: relative; }
.an-photo { margin-top: 26px; width: 204px; height: 238px; flex: none; border-radius: 24px; border: 8px solid #fff; background: #fff; overflow: hidden; position: relative; box-shadow: 0 10px 24px rgba(0, 40, 80, 0.22); }
.an-photo > * { border-radius: 16px; }
.an-body { flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; padding: 22px 28px 0; gap: 12px; min-height: 0; }
.an-foot { width: 100%; height: 72px; flex: none; background: #00427A; clip-path: polygon(0 40%, 100% 0, 100% 100%, 0 100%); display: flex; align-items: flex-end; justify-content: center; padding-bottom: 16px; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; color: #fff; }

/* Backs */
.b-original .sc-bhead, .b-classic .sc-bhead, .b-minimal .sc-bhead, .b-hex .sc-bhead { background: #fff; border-bottom: 1px solid #E2EAF2; }
.b-original .sc-bhead span, .b-classic .sc-bhead span, .b-minimal .sc-bhead span, .b-hex .sc-bhead span { color: #00427A; font-weight: 700; }
.b-minimal .sc-orange { order: -1; height: 10px; background: linear-gradient(90deg, #00427A 0 68%, #F28C28 68% 84%, #1BA1E2 84%); }
.b-minimal .sc-cyan { display: none; }
.b-minimal .sc-foot { background: #fff; color: #4A6382; border-top: 1px solid #E2EAF2; }
.b-hex .sc-orange { background: #1BA1E2; }
.b-original .sc-orange { background: #3A8DD4; height: 4px; }
.b-portrait .sc-orange { background: linear-gradient(90deg, #1BA1E2 0 70%, #F28C28 70%); }
.b-angled .sc-bhead { height: 88px; align-items: flex-start; padding-top: 16px; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 70%); }
.b-angled .sc-orange, .b-angled .sc-cyan { display: none; }
.b-angled .sc-foot { height: 64px; align-items: flex-end; padding-bottom: 12px; clip-path: polygon(0 38%, 100% 0, 100% 100%, 0 100%); }
`;

function Circuits() {
  return (
    <>
      <svg aria-hidden="true" width="160" height="212" viewBox="0 0 160 212" className="sc-circuits" style={{ right: "auto" }}>
        <g fill="none" stroke="#1BA1E2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 176 H46 L64 158 H118" />
          <path d="M0 198 H86 L98 186 H150" />
        </g>
        <g fill="#1BA1E2">
          <circle cx="118" cy="158" r="4" />
          <circle cx="150" cy="186" r="4" />
        </g>
      </svg>
      <svg aria-hidden="true" width="150" height="212" viewBox="282 0 150 212" className="sc-circuits" style={{ left: "auto" }}>
        <g fill="none" stroke="#1BA1E2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M432 34 H360 L340 54 H300" />
          <path d="M432 70 H380 L364 86 V128 L344 148 H290" />
          <path d="M432 112 H402 L392 122 V190 L376 206" />
        </g>
        <g fill="#1BA1E2">
          <circle cx="300" cy="54" r="4" />
          <circle cx="290" cy="148" r="4" />
          <circle cx="376" cy="206" r="4" />
        </g>
        <g fill="none" stroke="#F28C28" strokeWidth="1.6">
          <circle cx="340" cy="54" r="3" />
          <circle cx="364" cy="86" r="3" />
        </g>
      </svg>
    </>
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

function Photo({ card }: { card: CardData }) {
  return card.photoUrl ? (
    <img className="sc-ph" src={card.photoUrl} alt="" />
  ) : (
    <div className="sc-ph sc-initials">{initials(card.name)}</div>
  );
}

function Name({ card }: { card: CardData }) {
  return (
    <h2 className="sc-name" style={{ fontSize: nameSize(card.name) }}>
      {card.name}
    </h2>
  );
}

function Generation({ label }: { label: string }) {
  return (
    <div className="sc-gen">
      <span>GENERATION</span>
      <span>{label}</span>
    </div>
  );
}

function IdBox({ card }: { card: CardData }) {
  return (
    <div className="sc-idbox">
      <span className="sc-idl">ID NB:</span>
      <span className="sc-mono">{card.cardId}</span>
    </div>
  );
}

const LOGO_WHITE = "/brand/pn-logo-white.png";
const LOGO_COLOUR = "/brand/pn-logo.png";
const LOGO_ALT = "Passerelles Numériques";
const LOGO_MARK = "/brand/pn-mark.png";

/** Light-blue circuit traces and a low-poly wireframe, in the style of PNC's existing cards. */
function OriginalArt() {
  const blue = "#4FA3DC";
  const trace = { fill: "none", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const pad = (x: number, y: number, stroke: string) => (
    <circle key={`p${x}-${y}`} cx={x} cy={y} r={3.6} fill="#fff" stroke={stroke} strokeWidth={1.6} />
  );

  // Top-right: a bus of five traces coming down from the top edge, bending 45° to the left.
  const busA = [0, 1, 2, 3, 4].map((i) => {
    const x = 64 + 13 * i;
    const y = 20 + 13 * i;
    const end = [42, 54, 36, 58, 72][i]!;
    return { d: `M${x} 0 V${y} L${x - 30} ${y + 30} H${end}`, pad: [end, y + 30] as const };
  });
  // …and three from the right edge, bending down-left.
  const busB = [0, 1, 2].map((j) => {
    const y = 128 + 13 * j;
    const x = 152 - 13 * j;
    const end = [92, 108, 76][j]!;
    return { d: `M170 ${y} H${x} L${x - 22} ${y + 22} H${end}`, pad: [end, y + 22] as const };
  });

  // Left side: traces from the left edge, some stepping up or down at 45°.
  const left = [
    { y: 16, run: 54, step: 0, end: 118 },
    { y: 34, run: 30, step: 16, end: 150 },
    { y: 62, run: 70, step: 0, end: 104 },
    { y: 80, run: 44, step: -14, end: 170 },
    { y: 112, run: 22, step: 18, end: 132 },
    { y: 140, run: 64, step: 0, end: 156 },
    { y: 158, run: 36, step: 16, end: 96 },
    { y: 194, run: 50, step: 0, end: 140 },
    { y: 214, run: 28, step: -12, end: 112 },
    { y: 244, run: 60, step: 0, end: 84 },
  ].map(({ y, run, step, end }) => {
    const y2 = y + step;
    const d = step ? `M0 ${y} H${run} L${run + Math.abs(step)} ${y2} H${end}` : `M0 ${y} H${end}`;
    return { d, pad: [end, y2] as const };
  });

  // Bottom-right wireframe.
  const P = { a: [40, 150], b: [96, 96], c: [150, 34], d: [192, 118], e: [132, 166], f: [210, 176], g: [78, 182], h: [172, 70] } as const;
  type K = keyof typeof P;
  const edges: [K, K][] = [
    ["a", "b"], ["b", "c"], ["c", "h"], ["h", "d"], ["b", "h"], ["b", "e"], ["e", "d"], ["h", "e"],
    ["a", "e"], ["a", "g"], ["g", "e"], ["e", "f"], ["d", "f"],
  ];
  const tri = (k: K[]) => k.map((p) => P[p].join(",")).join(" ");

  return (
    <>
      <svg aria-hidden="true" className="or-art" style={{ top: 0, right: 0 }} width="170" height="200" viewBox="0 0 170 200">
        <defs>
          <linearGradient id="or-fade-tr" gradientUnits="userSpaceOnUse" x1="170" y1="0" x2="10" y2="190">
            <stop offset="0" stopColor={blue} stopOpacity="0.95" />
            <stop offset="1" stopColor={blue} stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <g {...trace} stroke="url(#or-fade-tr)">
          {busA.map((t) => <path key={t.d} d={t.d} />)}
          {busB.map((t) => <path key={t.d} d={t.d} />)}
        </g>
        {busA.map((t) => pad(t.pad[0], t.pad[1], "#8CC4EA"))}
        {busB.map((t) => pad(t.pad[0], t.pad[1], "#8CC4EA"))}
      </svg>
      <svg aria-hidden="true" className="or-art" style={{ top: 236, left: 0 }} width="190" height="262" viewBox="0 0 190 262">
        <defs>
          <linearGradient id="or-fade-l" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="180" y2="0">
            <stop offset="0" stopColor={blue} stopOpacity="0.8" />
            <stop offset="1" stopColor={blue} stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <g {...trace} strokeWidth={1.4} stroke="url(#or-fade-l)">
          {left.map((t) => <path key={t.d} d={t.d} />)}
          <path d="M22 16 V34 M14 140 V194" />
        </g>
        {left.map((t) => pad(t.pad[0], t.pad[1], "#B5DAF3"))}
      </svg>
      <svg aria-hidden="true" className="or-art" style={{ bottom: 0, right: 0 }} width="190" height="165" viewBox="0 0 230 200">
        <defs>
          <linearGradient id="or-fade-br" gradientUnits="userSpaceOnUse" x1="230" y1="200" x2="30" y2="30">
            <stop offset="0" stopColor="#7FA9CF" stopOpacity="0.95" />
            <stop offset="1" stopColor="#7FA9CF" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <polygon points={tri(["b", "h", "e"])} fill="#1BA1E2" fillOpacity="0.07" />
        <polygon points={tri(["e", "d", "f"])} fill="#1BA1E2" fillOpacity="0.1" />
        <polygon points={tri(["a", "g", "e"])} fill="#00427A" fillOpacity="0.04" />
        <g fill="none" stroke="url(#or-fade-br)" strokeWidth={1.3}>
          {edges.map(([u, v]) => (
            <line key={u + v} x1={P[u][0]} y1={P[u][1]} x2={P[v][0]} y2={P[v][1]} />
          ))}
        </g>
        {(Object.keys(P) as K[]).map((k, i) =>
          i % 3 === 0 ? (
            <circle key={k} cx={P[k][0]} cy={P[k][1]} r={4.5} fill="#fff" stroke="#7FA9CF" strokeWidth={1.4} />
          ) : (
            <circle key={k} cx={P[k][0]} cy={P[k][1]} r={2.8} fill="#7FA9CF" />
          ),
        )}
      </svg>
    </>
  );
}

function Front({ card, label, template }: { card: CardData; label: string; template: CardTemplate }) {
  switch (template) {
    case "original":
      return (
        <div className="sc t-original">
          <OriginalArt />
          <div className="or-head">
            <img src={LOGO_MARK} alt={LOGO_ALT} />
            <b>{label}</b>
          </div>
          <div className="or-photo">
            <Photo card={card} />
          </div>
          <Name card={card} />
          <div className="or-role">STUDENT</div>
          <div className="or-id">ID NB: {card.cardId}</div>
        </div>
      );
    case "classic":
      return (
        <div className="sc t-classic">
          <img className="cl-mark" src={LOGO_MARK} alt="" />
          <div className="cl-band-bg" />
          <div className="cl-head">
            <img src={LOGO_COLOUR} alt={LOGO_ALT} />
            <div className="cl-gen">
              <span>STUDENT ID CARD</span>
              <b>{label}</b>
            </div>
          </div>
          <div className="cl-photo">
            <div className="cl-pic">
              <Photo card={card} />
            </div>
          </div>
          <Name card={card} />
          <div className="cl-rule" />
          <span className="cl-role">STUDENT</span>
          <div className="cl-body">
            <IdBox card={card} />
          </div>
          <div className="cl-foot">Passerelles Numériques Cambodia</div>
        </div>
      );
    case "hex":
      return (
        <div className="sc t-hex">
          <div className="hx-dots" />
          <div className="hx-head">
            <img src={LOGO_COLOUR} alt={LOGO_ALT} />
            <div className="hx-gen">
              <span>GEN</span>
              <b>{label}</b>
            </div>
          </div>
          <div className="hx-photo">
            <div className="hx-hex hx-acc2" />
            <div className="hx-hex hx-ring" />
            <div className="hx-hex hx-inner">
              <Photo card={card} />
            </div>
            <div className="hx-hex hx-acc" />
          </div>
          <Name card={card} />
          <div className="hx-role">
            <i />
            STUDENT
            <i />
          </div>
          <div className="hx-term sc-mono">
            <span className="p">&gt;</span>
            <span className="k">ID NB:</span>
            <span>{card.cardId}</span>
            <span className="c" />
          </div>
          <div className="hx-foot">
            <span>Passerelles Numériques Cambodia</span>
            <span className="hx-sq">
              <i />
              <i />
              <i />
            </span>
          </div>
        </div>
      );
    case "minimal":
      return (
        <div className="sc t-minimal">
          <div className="mn-bar" />
          <div className="mn-head">
            <img src={LOGO_COLOUR} alt={LOGO_ALT} />
            <div className="mn-gen">
              <span>GENERATION</span>
              <b>{label}</b>
            </div>
          </div>
          <div className="mn-photo">
            <Photo card={card} />
          </div>
          <div className="mn-info">
            <Name card={card} />
            <span className="mn-role">Student</span>
          </div>
          <div className="mn-id">
            <span className="sc-idl">ID NB:</span>
            <span className="sc-mono">{card.cardId}</span>
          </div>
          <div className="mn-foot">
            <i />
            Passerelles Numériques Cambodia
          </div>
        </div>
      );
    case "portrait":
      return (
        <div className="sc t-portrait">
          <div className="pt-photo">
            <Photo card={card} />
            <div className="pt-shade" />
            <div className="pt-logo">
              <img src={LOGO_WHITE} alt={LOGO_ALT} />
            </div>
            <div className="pt-gen">{label}</div>
            <div className="pt-who">
              <Name card={card} />
              <span>STUDENT</span>
            </div>
          </div>
          <div className="pt-line" />
          <div className="pt-info">
            <div className="pt-id">
              <span className="sc-idl">ID NB:</span>
              <span className="sc-mono">{card.cardId}</span>
            </div>
            <hr />
            <div>
              <span className="sc-cap">GENERATION</span>
              <b>{label}</b>
            </div>
          </div>
          <Footer />
        </div>
      );
    case "angled":
      return (
        <div className="sc t-angled">
          <div className="an-layer" style={{ height: 300, background: "#1BA1E2" }} />
          <div className="an-layer" style={{ height: 288, background: "#F28C28" }} />
          <div className="an-layer" style={{ height: 274, background: "#00427A" }} />
          <div className="an-head">
            <img src={LOGO_WHITE} alt={LOGO_ALT} style={{ height: 52, width: "auto" }} />
            <Generation label={label} />
          </div>
          <div className="an-photo">
            <Photo card={card} />
          </div>
          <div className="an-body">
            <Name card={card} />
            <span className="sc-pill">STUDENT</span>
            <IdBox card={card} />
          </div>
          <div className="an-foot">Passerelles Numériques Cambodia</div>
        </div>
      );
    default:
      return (
        <div className="sc t-circuit">
          <div className="sc-head">
            <Circuits />
            <img src={LOGO_WHITE} alt={LOGO_ALT} style={{ position: "relative", height: 54, width: "auto" }} />
            <Generation label={label} />
          </div>
          <div className="sc-orange" />
          <div className="sc-photo">
            <Photo card={card} />
          </div>
          <div className="sc-body">
            <Name card={card} />
            <span className="sc-pill">STUDENT</span>
            <IdBox card={card} />
          </div>
          <Footer />
        </div>
      );
  }
}

export function CardFront({
  card,
  label,
  template = "circuit",
  rounded,
}: {
  card: CardData;
  label: string;
  template?: CardTemplate;
  rounded?: boolean;
}) {
  return (
    <div className={`sc-box${rounded ? " sc-round" : ""}`}>
      <Front card={card} label={label} template={template} />
    </div>
  );
}

const LIGHT_BACK_HEADER: CardTemplate[] = ["original", "classic", "minimal", "hex"];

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
  const light = LIGHT_BACK_HEADER.includes(settings.template);
  return (
    <div className={`sc-box${rounded ? " sc-round" : ""}`}>
      <div className={`sc b-${settings.template}`}>
        <div className="sc-bhead">
          <img src={light ? LOGO_COLOUR : LOGO_WHITE} alt={LOGO_ALT} style={{ height: 38, width: "auto" }} />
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
                SIGNATURE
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
            <span className="sc-idl">ID NB:</span>
            <span className="sc-mono">{card.cardId}</span>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

/* ---------- A4 print sheets: cut lines and marks, mirrored backs ---------- */

/** Print styles for the chosen size (A4 landscape for ID cards, portrait for badges). */
export function sheetCss(size: CardSize) {
  const [pw, ph] = size.landscape ? [297, 210] : [210, 297];
  return `
.sc-sheet { width: ${pw}mm; height: ${ph}mm; background: #fff; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.sc-sheet-label { position: absolute; top: 5mm; left: 8mm; font: 600 8pt system-ui, sans-serif; color: #64748b; }
.sc-grid { display: grid; gap: 6mm; }
.sc-cell { position: relative; width: var(--cw); height: var(--ch); }
/* Cutting line: a thin solid line right on the card's edge (drawn outside it, so the card keeps its exact size). */
.sc-cell .sc-box { outline: 0.3mm solid #475569; outline-offset: 0; }
.sc-mark { position: absolute; background: #94a3b8; }
.sc-mark.h { height: 0.2mm; width: 2.4mm; }
.sc-mark.v { width: 0.2mm; height: 2.4mm; }
@media screen { .sc-sheet { box-shadow: 0 1px 8px rgba(15, 39, 68, 0.15); } }
@media print {
  @page { size: A4 ${size.landscape ? "landscape" : "portrait"}; margin: 0; }
  html, body { background: #fff !important; }
  .no-print { display: none !important; }
  .sc-sheet { break-after: page; box-shadow: none; }
  .sc-sheet.sc-last { break-after: auto; }
}
`;
}

/** How many cards fit on one A4 sheet for a size. */
export function cardsPerSheet(size: CardSize) {
  return size.cols * size.rows;
}

/** Which way to flip the paper for double-sided printing. */
export function duplexHint(size: CardSize) {
  return size.landscape ? "landscape, flip on short edge" : "portrait, flip on long edge";
}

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
  const size = resolveSize(settings);
  const COLS = size.cols;
  const ROWS = size.rows;
  const PER_SHEET = COLS * ROWS;
  const grid = { gridTemplateColumns: `repeat(${COLS}, ${size.w}mm)`, gridTemplateRows: `repeat(${ROWS}, ${size.h}mm)` };

  // One card: front and back side by side on a single page (no double-sided printing needed).
  if (cards.length === 1) {
    const card = cards[0]!;
    return (
      <div className="sc-sheet sc-last">
        <span className="sc-sheet-label">{card.cardId} · front and back</span>
        <div className="sc-grid" style={{ gridTemplateColumns: `repeat(2, ${size.w}mm)`, gridTemplateRows: `${size.h}mm` }}>
          <div className="sc-cell">
            <CardFront card={card} label={label} template={settings.template} />
            <CutMarks />
          </div>
          <div className="sc-cell">
            <CardBack card={card} settings={settings} signatureUrl={signatureUrl} />
            <CutMarks />
          </div>
        </div>
      </div>
    );
  }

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
              <div className="sc-grid" style={grid}>
                {Array.from({ length: PER_SHEET }, (_, i) => (
                  <div key={i} className="sc-cell">
                    {sheet[i] && (
                      <>
                        <CardFront card={sheet[i]!} label={label} template={settings.template} />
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
              <div className="sc-grid" style={grid}>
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
