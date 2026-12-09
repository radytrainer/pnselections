"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  AlertTriangle,
  Cake,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardX,
  House,
  Info,
  Keyboard,
  ListChecks,
  MapPin,
  Minus,
  MousePointerClick,
  Plus,
  Presentation,
  Quote,
  School,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudentAvatar } from "@/components/students/StudentAvatar";
import { buildSections, buildVac, type Need, type Row } from "@/components/committee/SocialFormSummary";
import { bodyFont, titleFont } from "@/components/committee/presentationFonts";
import {
  CATEGORY_LABELS,
  FAILED_HOME_VISIT_THRESHOLD,
  isFailedHomeVisit,
  VAC_TIER_LABELS,
  type SocialFormCategory,
  type VacTier,
} from "@/features/social-form/scoring";
import type { SocialAssessmentRow } from "@/services/committeeService";
import { cn } from "@/lib/utils";

export type PresentationFact = { kind: "gender" | "age" | "province" | "school"; value: string };

export type PresentationStudent = {
  name: string;
  code?: string | null;
  photoPath: string | null;
  initials: string;
  facts: PresentationFact[];
};

type SectionSlide = { kind: "section"; title: string; icon: LucideIcon; rows: Row[] };
type Slide =
  | { kind: "overview"; title: string; icon: LucideIcon }
  | SectionSlide
  | { kind: "summary"; title: string; icon: LucideIcon };

/** A row with where it lives, so summary/overview items can jump to it. */
type Located = Row & { section: string; icon: LucideIcon; slide: number; row: number };

// ---------------------------------------------------------------------------
// Notebook look: paper, ink, highlighters, sticky notes
// ---------------------------------------------------------------------------
const INK = "#26304a";
const INK_SOFT = "#6a6577";
const PAPER = "#fffcf3";
/** A hand-drawn box (uneven corners). */
const HAND = "255px 18px 225px 18px / 18px 225px 18px 255px";
const HAND_SMALL = "120px 10px 110px 10px / 10px 110px 10px 120px";

const PAPER_STYLE: CSSProperties = {
  backgroundColor: PAPER,
  // Ruled lines + red margin + a soft shadow where the page meets the binding.
  backgroundImage: [
    "linear-gradient(90deg, rgba(60,40,20,0.10) 0, rgba(60,40,20,0) 2.2rem)",
    "linear-gradient(90deg, transparent calc(3.4rem - 1px), rgba(220,80,80,0.35) calc(3.4rem - 1px), rgba(220,80,80,0.35) calc(3.4rem + 1px), transparent calc(3.4rem + 1px))",
    "repeating-linear-gradient(180deg, transparent 0, transparent 31px, rgba(80,120,200,0.14) 31px, rgba(80,120,200,0.14) 32px)",
  ].join(", "),
  color: INK,
  boxShadow: "0 1px 1px rgba(0,0,0,0.06), 0 18px 40px -18px rgba(70,45,10,0.45)",
};

/** Need → ink color, highlighter and sticky-note color. Always shown with an icon and a word. */
const NEED: Record<Need, { label: string; plural: string; icon: LucideIcon; ink: string; mark: string; bar: string; note: string }> = {
  high: { label: "Concern", plural: "Concerns", icon: AlertTriangle, ink: "#be123c", mark: "rgba(251,113,133,0.38)", bar: "rgba(244,63,94,0.75)", note: "#ffe1e6" },
  medium: { label: "Watch", plural: "To watch", icon: AlertCircle, ink: "#b45309", mark: "rgba(250,204,21,0.5)", bar: "rgba(245,158,11,0.75)", note: "#fff1b8" },
  low: { label: "OK", plural: "Strengths", icon: CheckCircle2, ink: "#15803d", mark: "rgba(74,222,128,0.38)", bar: "rgba(34,197,94,0.7)", note: "#dcfce7" },
};
const NEEDS: Need[] = ["high", "medium", "low"];

const FACT_ICON: Record<PresentationFact["kind"], LucideIcon> = { gender: UserRound, age: Cake, province: MapPin, school: School };

/** Highlighter colour per poverty category / checklist tier (same meaning as the app's badges). */
const CATEGORY_MARK: Record<SocialFormCategory | "failed", string> = {
  very_poor: "rgba(74,222,128,0.4)",
  poor: "rgba(96,165,250,0.4)",
  medium: "rgba(251,191,36,0.45)",
  relatively_well_off: "rgba(148,163,184,0.45)",
  failed: "rgba(251,113,133,0.45)",
};
const VAC_MARK: Record<VacTier, string> = { high: NEED.high.mark, moderate: NEED.medium.mark, low: NEED.low.mark };

/** Text-size steps for the A− / A+ buttons (multiplies the page's base size). */
const SCALES = [0.85, 1, 1.15, 1.3, 1.5];
/** Smallest automatic shrink when a page doesn't fit; below that the page scrolls. */
const MIN_FIT = 0.6;
/** Base page text size (everything on a page is sized in em from this). */
const slideFont = (scale: number) => `calc(clamp(13px, 0.8vw + 0.45vh, 19px) * ${scale})`;
/** Max poverty score on the gauge. */
const POVERTY_MAX = 60;
/** Page-turn length (the keyframes below use it too). */
const TURN_MS = 900;

const BOOK_CSS = `
.pn-turn { backface-visibility: hidden; will-change: transform; animation-duration: ${TURN_MS}ms; animation-timing-function: cubic-bezier(.45,.05,.25,1); animation-fill-mode: forwards; }
.pn-turn-fwd { transform-origin: left center; animation-name: pn-fwd; }
.pn-turn-back { transform-origin: right center; animation-name: pn-back; }
@keyframes pn-fwd { 0% { transform: rotateY(0deg); } 70% { opacity: 1; } 100% { transform: rotateY(-118deg); opacity: 0; } }
@keyframes pn-back { 0% { transform: rotateY(0deg); } 70% { opacity: 1; } 100% { transform: rotateY(118deg); opacity: 0; } }
.pn-gloss { position: absolute; inset: 0; pointer-events: none; animation: pn-fade-in ${TURN_MS}ms ease-in forwards; }
@keyframes pn-fade-in { from { opacity: 0; } to { opacity: 1; } }
.pn-shade { position: absolute; inset: 0; pointer-events: none; animation: pn-fade-out ${TURN_MS}ms ease-out forwards; }
@keyframes pn-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes pn-ink { from { opacity: 0; transform: translateY(4px); filter: blur(1.5px); } to { opacity: 1; transform: none; filter: none; } }
@media (prefers-reduced-motion: reduce) { .pn-turn, .pn-gloss, .pn-shade { display: none; } }
`;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** False inside the page that is turning away: it shows its content as it was, without entrance animations. */
const AnimateContext = createContext(true);

/** Ink appearing on the page: fades in shortly after the page opens (staggered by `i`). */
function Reveal({ i = 0, className, style, children }: { i?: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  const animate = useContext(AnimateContext) && !prefersReducedMotion();
  return (
    <div className={className} style={animate ? { animation: "pn-ink 600ms ease-out both", animationDelay: `${180 + Math.min(i, 14) * 70}ms`, ...style } : style}>
      {children}
    </div>
  );
}

/** Counts up from 0 to the value when the page opens. */
function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const animate = useContext(AnimateContext);
  const [shown, setShown] = useState(() => (!animate || prefersReducedMotion() ? value : 0));
  useEffect(() => {
    if (!animate || prefersReducedMotion()) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now() + 250;
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      setShown(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, animate]);
  return <>{Number.isInteger(value) ? Math.round(shown) : shown.toFixed(1)}</>;
}

/** True shortly after the page opens (at once on the turning page), so CSS transitions animate from their start. */
function useEntered() {
  const animate = useContext(AnimateContext);
  const [entered, setEntered] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const t = window.setTimeout(() => setEntered(true), 250);
    return () => window.clearTimeout(t);
  }, [animate]);
  return entered;
}

/** Text with a highlighter stroke behind it. */
function Mark({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn("box-decoration-clone px-[0.15em]", className)}
      style={{ backgroundImage: `linear-gradient(176deg, transparent 38%, ${color} 40%, ${color} 88%, transparent 90%)` }}
    >
      {children}
    </span>
  );
}

/** A hand-drawn wavy underline. */
function Squiggle({ color = INK, className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 200 10" preserveAspectRatio="none" className={cn("block h-[0.4em] w-full", className)} aria-hidden>
      <path d="M2 6 Q 18 1, 34 6 T 66 6 T 98 6 T 130 6 T 162 6 T 198 5" stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** "Concern" / "Watch" / "OK" written and circled in the need's ink. */
function NeedTag({ need, className }: { need: Need; className?: string }) {
  const n = NEED[need];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-[0.25em] border-[1.5px] px-[0.5em] py-[0.02em] text-[0.78em] font-bold", className)}
      style={{ color: n.ink, borderColor: n.ink, borderRadius: HAND_SMALL }}
    >
      <n.icon className="size-[1em]" strokeWidth={2.4} />
      {n.label}
    </span>
  );
}

/** Heading text in the title handwriting. */
function Title({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={cn("leading-none font-bold", className)} style={{ fontFamily: "var(--font-title)", ...style }}>
      {children}
    </span>
  );
}

/** The student's photo as a taped polaroid. */
function Polaroid({ student, tilt = -2, size }: { student: PresentationStudent; tilt?: number; size: string }) {
  return (
    <div className="relative mx-auto w-full bg-white p-[0.55em] pb-[0.4em] shadow-[0_2px_4px_rgba(0,0,0,0.12),0_12px_24px_-12px_rgba(0,0,0,0.35)]" style={{ transform: `rotate(${tilt}deg)` }}>
      <span
        aria-hidden
        className="absolute -top-[0.7em] left-1/2 z-10 h-[1.5em] w-[5.5em] -translate-x-1/2 rotate-[-3deg] bg-[#f5e6a8]/75 shadow-sm"
        style={{ clipPath: "polygon(3% 0, 97% 4%, 100% 100%, 0 96%)" }}
      />
      <StudentAvatar
        photoPath={student.photoPath}
        initials={student.initials}
        shape="square"
        size={size}
        displayWidth={520}
        className="rounded-none text-[3em] font-medium"
        zoomable
        alt={student.name}
      />
      <div className="pt-[0.35em] text-center">
        <Title className="block text-[1.7em]">{student.name}</Title>
        {student.code && (
          <span className="text-[0.8em]" style={{ color: INK_SOFT }}>
            {student.code}
          </span>
        )}
      </div>
    </div>
  );
}

/** A sticky note. */
function Sticky({ color, tilt = 0, className, children }: { color: string; tilt?: number; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn("relative p-[0.8em] shadow-[0_1px_2px_rgba(0,0,0,0.1),0_10px_18px_-12px_rgba(0,0,0,0.45)]", className)}
      style={{ backgroundColor: color, transform: `rotate(${tilt}deg)`, borderBottomRightRadius: "1.2em 0.4em" }}
    >
      {children}
    </div>
  );
}

/**
 * Full-screen view of one home visit for the selection committee
 * (projector/TV), styled as a handwritten notebook: an overview page, one
 * page per Social Form section, and a closing summary. Next/Previous turn the
 * page like a book. Click a card to spotlight it.
 */
export function SocialFormPresentation({
  assessment,
  student,
}: {
  assessment: SocialAssessmentRow;
  student: PresentationStudent;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Presentation />
        Present
      </Button>
      {open && <PresentationView assessment={assessment} student={student} onClose={() => setOpen(false)} />}
    </>
  );
}

type Turn = { key: number; slide: number; dir: 1 | -1; font: string };

function PresentationView({
  assessment,
  student,
  onClose,
}: {
  assessment: SocialAssessmentRow;
  student: PresentationStudent;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const touchX = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  /** The page currently turning away (drawn over the new page), if any. */
  const [turn, setTurn] = useState<Turn | null>(null);
  const [scaleIdx, setScaleIdx] = useState(1);
  /** Spotlighted card on the current page (row index), or null. */
  const [spot, setSpot] = useState<number | null>(null);

  const category = assessment.category as SocialFormCategory;
  const failed = isFailedHomeVisit(assessment.final_score ?? 0, assessment.manual_failed);
  const scoreLabel = failed ? "Failed Home Visit" : CATEGORY_LABELS[category];
  const scoreMark = CATEGORY_MARK[failed ? "failed" : category] ?? CATEGORY_MARK.medium;
  const vac = useMemo(() => buildVac(assessment), [assessment]);
  // A checklist with nothing answered has no meaningful score (0/36 would read as "high vulnerability").
  const vacRecorded = !!vac.tier && vac.answered > 0 && assessment.vac_total_score != null;

  const slides = useMemo<Slide[]>(() => {
    const list: Slide[] = [{ kind: "overview", title: "Overview", icon: UserRound }];
    if (vac.rows.length) list.push({ kind: "section", title: "Vulnerability Checklist", icon: ListChecks, rows: vac.rows });
    for (const sec of buildSections(assessment)) {
      if (sec.rows.length) list.push({ kind: "section", title: sec.title, icon: sec.icon, rows: sec.rows });
    }
    list.push({ kind: "summary", title: "Summary", icon: ClipboardCheck });
    return list;
  }, [assessment, vac]);

  /** Every need-tagged answer, with its page/row, for the overview notes and the summary. */
  const located = useMemo<Located[]>(() => {
    const out: Located[] = [];
    slides.forEach((s, slide) => {
      if (s.kind !== "section") return;
      s.rows.forEach((r, row) => {
        if (r.need) out.push({ ...r, section: s.title, icon: s.icon, slide, row });
      });
    });
    return out;
  }, [slides]);
  const counts = { high: 0, medium: 0, low: 0 };
  for (const l of located) counts[l.need!] += 1;
  const concerns = located.filter((l) => l.need === "high");
  const areas = slides.flatMap((s, i) => (s.kind === "section" ? [{ title: s.title, icon: s.icon, slide: i, total: s.rows.length }] : []));

  const pageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const last = slides.length - 1;
  const go = useCallback(
    (i: number, spotlight: number | null = null) => {
      const next = Math.max(0, Math.min(last, i));
      if (next !== index && !prefersReducedMotion()) {
        // The page we're leaving turns away on top, at the size it was shown.
        setTurn({ key: Date.now(), slide: index, dir: next > index ? 1 : -1, font: contentRef.current?.style.fontSize || slideFont(1) });
      }
      setIndex(next);
      setSpot(spotlight);
    },
    [last, index],
  );

  // The turning page goes away when its animation ends (with a timer as a fallback).
  useEffect(() => {
    if (!turn) return;
    const t = window.setTimeout(() => setTurn((cur) => (cur?.key === turn.key ? null : cur)), TURN_MS + 80);
    return () => window.clearTimeout(t);
  }, [turn]);

  const close = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onClose();
  }, [onClose]);

  // Real full screen when the browser allows it (falls back to a fixed overlay).
  useEffect(() => {
    rootRef.current?.requestFullscreen?.().catch(() => {});
    const onFs = () => {
      if (!document.fullscreenElement) onClose();
    };
    document.addEventListener("fullscreenchange", onFs);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else if (e.key === "Escape") {
        if (spot != null) setSpot(null); // first Esc clears the spotlight
        else close();
      } else if (e.key === "+" || e.key === "=") setScaleIdx((s) => Math.min(SCALES.length - 1, s + 1));
      else if (e.key === "-") setScaleIdx((s) => Math.max(0, s - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, spot, go, close]);

  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>("[aria-current=step]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [index]);

  const comments = assessment.visitor_comments?.trim() || null;
  const facts = [
    { label: "Poverty certificate", value: assessment.poverty_certificate ?? "" },
    { label: "Distance from town", value: assessment.distance_from_town ?? "" },
  ].filter((f) => f.value);

  // ---- Fit to the page: shrink the text (everything is sized in em) until the page fits without scrolling.
  const [viewport, setViewport] = useState("");
  const [tick, setTick] = useState(0);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const onResize = () => setViewport(`${window.innerWidth}x${window.innerHeight}`);
    onResize();
    window.addEventListener("resize", onResize);
    // The handwriting fonts finishing loading change every size: fit again.
    document.fonts?.ready.then(() => setTick((t) => t + 1)).catch(() => {});
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    // A photo finishing loading changes the page's height: fit again.
    const c = contentRef.current;
    if (!c) return;
    const onLoad = () => setTick((t) => t + 1);
    c.addEventListener("load", onLoad, true);
    return () => c.removeEventListener("load", onLoad, true);
  }, [index]);
  useLayoutEffect(() => {
    // Largest size (≤ the chosen A size) that fits, found by trying sizes before paint.
    const page = pageRef.current;
    const c = contentRef.current;
    if (!page || !c) return;
    const cs = getComputedStyle(page);
    const avail = page.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fits = (f: number) => {
      c.style.fontSize = slideFont(SCALES[scaleIdx] * f);
      return c.offsetHeight <= avail;
    };
    let best = 1;
    if (!fits(1)) {
      let lo = MIN_FIT;
      let hi = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      best = lo;
    }
    c.style.fontSize = slideFont(SCALES[scaleIdx] * best);
    setFit(best);
  }, [index, scaleIdx, viewport, tick]);

  /** One page's content (the open page, or the one turning away). */
  const renderPage = (i: number, live: boolean) => {
    const s = slides[i];
    const noop = () => {};
    if (s.kind === "overview") {
      return (
        <OverviewPage
          student={student}
          assessment={assessment}
          scoreLabel={scoreLabel}
          scoreMark={scoreMark}
          vac={vac}
          vacRecorded={vacRecorded}
          counts={counts}
          areaCount={areas.length}
          concerns={concerns}
          onJump={live ? (l) => go(l.slide, l.row) : noop}
          onSeeAll={live ? () => go(last) : noop}
          onStart={live ? () => go(1) : noop}
          comments={comments}
          facts={facts}
        />
      );
    }
    if (s.kind === "section") {
      const n = areas.findIndex((a) => a.slide === i) + 1;
      return <SectionPage slide={s} number={n} of={areas.length} student={student} spot={live ? spot : null} onSpot={live ? setSpot : noop} />;
    }
    return (
      <SummaryPage
        located={located}
        counts={counts}
        areas={areas}
        score={assessment.final_score ?? 0}
        scoreLabel={scoreLabel}
        scoreMark={scoreMark}
        vacScore={vacRecorded ? assessment.vac_total_score : null}
        vacLabel={vacRecorded ? VAC_TIER_LABELS[vac.tier!] : null}
        vacMark={vacRecorded ? VAC_MARK[vac.tier!] : ""}
        onJump={live ? (l) => go(l.slide, l.row) : noop}
        onArea={live ? (k) => go(k) : noop}
        comments={comments}
        facts={facts}
      />
    );
  };

  const slide = slides[index];
  const sheet = "absolute inset-x-[2.5vw] inset-y-[2vh] rounded-[4px] sm:inset-x-[4.5vw]";
  const pagePadding = "pl-[4.4rem] pr-[2.5rem] pt-[1.6rem] pb-[2rem] sm:pr-[3.5rem]";

  const view = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Social form presentation — ${student.name}`}
      className={cn("fixed inset-0 z-[200] flex flex-col overflow-hidden", bodyFont.variable, titleFont.variable)}
      style={{
        fontFamily: "var(--font-body), system-ui, sans-serif",
        color: INK,
        background: "radial-gradient(ellipse at 50% 40%, #efe7d6 0%, #e2d6bd 60%, #d3c4a5 100%)",
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 60) go(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      <style>{BOOK_CSS}</style>

      {/* Top bar */}
      <header className="relative z-10 flex items-center gap-3 border-b border-dashed border-[#bfae8b] bg-[#f6efdf]/90 px-4 py-2 backdrop-blur sm:px-6">
        <StudentAvatar photoPath={student.photoPath} initials={student.initials} size="size-10" className="shadow ring-2 ring-white" />
        <div className="min-w-0 leading-tight">
          <Title className="block truncate text-[1.6rem]">{student.name}</Title>
          <p className="truncate text-xs" style={{ color: INK_SOFT }}>
            Home visit #{assessment.visit_number}
            {assessment.visit_date ? ` · ${assessment.visit_date}` : ""}
            {assessment.visitor_name ? ` · by ${assessment.visitor_name}` : ""}
          </p>
        </div>
        <div className="mx-auto hidden min-w-0 items-center gap-2 lg:flex">
          <slide.icon className="size-4" />
          <Title className="truncate text-[1.45rem]">{slide.title}</Title>
          <span className="text-xs tabular-nums" style={{ color: INK_SOFT }}>
            page {index + 1} of {slides.length}
          </span>
        </div>
        <div className="ml-auto hidden items-center gap-3 md:flex lg:ml-0">
          <span className="text-sm font-bold">
            {assessment.final_score} pts · <Mark color={scoreMark}>{scoreLabel}</Mark>
          </span>
          {concerns.length > 0 && (
            <span className="text-sm font-bold" style={{ color: NEED.high.ink }}>
              <AlertTriangle className="mr-1 inline size-3.5 align-[-2px]" />
              {concerns.length} concern{concerns.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="flex items-center rounded-lg border border-[#cdbd9a] bg-white/60 max-md:ml-auto">
          <Button variant="ghost" size="icon-sm" onClick={() => setScaleIdx((s) => Math.max(0, s - 1))} disabled={scaleIdx === 0} aria-label="Smaller text">
            <Minus />
          </Button>
          <span className="px-1 text-xs select-none">A</span>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setScaleIdx((s) => Math.min(SCALES.length - 1, s + 1))}
            disabled={scaleIdx === SCALES.length - 1}
            aria-label="Larger text"
          >
            <Plus />
          </Button>
        </div>
        <Button variant="ghost" size="icon" onClick={close} aria-label="Close presentation (Esc)">
          <X />
        </Button>
      </header>

      {/* The book */}
      <main className="relative min-h-0 flex-1 [perspective:2400px]" onClick={() => spot != null && setSpot(null)}>
        {/* Pages underneath */}
        <div aria-hidden className={cn(sheet, "translate-x-[7px] translate-y-[7px]")} style={{ ...PAPER_STYLE, backgroundImage: "none", backgroundColor: "#f1e9d6" }} />
        <div aria-hidden className={cn(sheet, "translate-x-[3.5px] translate-y-[3.5px]")} style={{ ...PAPER_STYLE, backgroundImage: "none", backgroundColor: "#f8f1e1" }} />

        {/* The open page */}
        <article className={sheet} style={PAPER_STYLE}>
          <div ref={pageRef} className={cn("absolute inset-0 flex overflow-y-auto", pagePadding)}>
            <div key={index} ref={contentRef} className="m-auto w-full min-w-0" style={{ fontSize: slideFont(SCALES[scaleIdx] * fit) }}>
              {renderPage(index, true)}
            </div>
          </div>
          {/* Shadow of the page turning over it */}
          {turn && (
            <div
              key={`shade-${turn.key}`}
              className="pn-shade"
              style={{
                background: `linear-gradient(${turn.dir === 1 ? 90 : 270}deg, rgba(40,25,5,0.28), rgba(40,25,5,0.06) 45%, transparent 75%)`,
              }}
            />
          )}
          <PageNumber n={index + 1} />
        </article>

        {/* The page turning away */}
        {turn && (
          <article
            key={turn.key}
            aria-hidden
            inert
            className={cn(sheet, "pn-turn", turn.dir === 1 ? "pn-turn-fwd" : "pn-turn-back")}
            style={PAPER_STYLE}
            onAnimationEnd={(e) => e.target === e.currentTarget && setTurn((cur) => (cur?.key === turn.key ? null : cur))}
          >
            <div className={cn("absolute inset-0 flex overflow-hidden", pagePadding)}>
              <div className="m-auto w-full min-w-0" style={{ fontSize: turn.font }}>
                <AnimateContext.Provider value={false}>{renderPage(turn.slide, false)}</AnimateContext.Provider>
              </div>
            </div>
            <div
              className="pn-gloss"
              style={{
                background: `linear-gradient(${turn.dir === 1 ? 270 : 90}deg, rgba(40,25,5,0.32), rgba(255,255,255,0.15) 40%, transparent 70%)`,
              }}
            />
            <PageNumber n={turn.slide + 1} />
          </article>
        )}

        <SideArrow side="left" disabled={index === 0} onClick={() => go(index - 1)} />
        <SideArrow side="right" disabled={index === last} onClick={() => go(index + 1)} />
      </main>

      {/* Bookmarks */}
      <footer className="relative z-10 flex items-center gap-2 border-t border-dashed border-[#bfae8b] bg-[#f6efdf]/90 px-3 py-1.5 backdrop-blur sm:px-6">
        <Button variant="outline" size="sm" onClick={() => go(index - 1)} disabled={index === 0} className="sm:hidden" aria-label="Previous page">
          <ChevronLeft />
        </Button>
        <nav ref={navRef} className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Pages">
          {slides.map((s, i) => {
            const count = s.kind === "section" ? s.rows.filter((r) => r.need === "high").length : 0;
            const current = i === index;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => go(i)}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 px-3 py-1 text-sm whitespace-nowrap transition-[background-color,transform] duration-200",
                  current ? "-translate-y-0.5 bg-white font-bold shadow-sm" : "hover:bg-white/60",
                )}
                style={{ borderRadius: HAND_SMALL, color: current ? INK : INK_SOFT }}
              >
                {i < index ? <CheckCircle2 className="size-3.5" style={{ color: NEED.low.ink }} /> : <s.icon className="size-3.5" />}
                {s.title}
                {count > 0 && (
                  <span className="flex size-4 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: NEED.high.ink }} aria-label={`${count} concerns`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <span className="hidden shrink-0 items-center gap-1.5 text-xs xl:flex" style={{ color: INK_SOFT }}>
          <Keyboard className="size-3.5" /> ← → turn the page · Esc to close
        </span>
        <Button variant="outline" size="sm" onClick={() => go(index + 1)} disabled={index === last} className="sm:hidden" aria-label="Next page">
          <ChevronRight />
        </Button>
      </footer>
    </div>
  );

  return createPortal(view, document.body);
}

function PageNumber({ n }: { n: number }) {
  return (
    <span className="pointer-events-none absolute right-[1.4rem] bottom-[0.5rem] text-lg" style={{ color: INK_SOFT, fontFamily: "var(--font-title)" }}>
      — {n} —
    </span>
  );
}

function SideArrow({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      disabled={disabled}
      aria-label={side === "left" ? "Previous page" : "Next page"}
      className={cn(
        "absolute top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-[#cdbd9a] bg-[#fffaf0] p-2.5 shadow-md transition-[transform,opacity] hover:scale-110 disabled:pointer-events-none disabled:opacity-0 sm:block",
        side === "left" ? "left-[0.6vw]" : "right-[0.6vw]",
      )}
      style={{ color: INK }}
    >
      <Icon className="size-6" />
    </button>
  );
}

/** Page heading: small kicker, icon and handwritten title with a wavy underline. */
function PageTitle({ icon: Icon, title, kicker, right }: { icon: LucideIcon; title: string; kicker?: string; right?: ReactNode }) {
  return (
    <Reveal className="mb-[1em] flex flex-wrap items-end justify-between gap-[0.8em]">
      <div>
        {kicker && (
          <p className="text-[0.85em]" style={{ color: INK_SOFT }}>
            {kicker}
          </p>
        )}
        <h2 className="inline-flex items-center gap-[0.35em]">
          <Icon className="size-[1.4em]" strokeWidth={2} />
          <Title className="text-[2.6em]">{title}</Title>
        </h2>
        <Squiggle className="mt-[0.1em] w-[60%]" color="#c2410c" />
      </div>
      {right}
    </Reveal>
  );
}

/** Concerns / to watch / strengths tallied on a hand-drawn bar. */
function NeedBalance({ counts, className }: { counts: Record<Need, number>; className?: string }) {
  const entered = useEntered();
  const total = counts.high + counts.medium + counts.low;
  if (!total) return null;
  return (
    <div className={cn("min-w-[16em]", className)}>
      <div className="flex h-[0.75em] overflow-hidden border-[1.5px] bg-white/60" style={{ borderColor: INK, borderRadius: HAND_SMALL }}>
        {NEEDS.map((n) =>
          counts[n] ? (
            <div key={n} className="h-full transition-[width] duration-700 ease-out" style={{ width: entered ? `${(counts[n] / total) * 100}%` : "0%", background: NEED[n].bar }} />
          ) : null,
        )}
      </div>
      <div className="mt-[0.3em] flex flex-wrap gap-x-[1em] gap-y-[0.1em] text-[0.88em]">
        {NEEDS.map((n) => {
          const N = NEED[n];
          return (
            <span key={n} className="inline-flex items-center gap-[0.3em]">
              <N.icon className="size-[1em]" style={{ color: N.ink }} strokeWidth={2.4} />
              <span className="font-bold">{counts[n]}</span> {N.plural.toLowerCase()}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** A hand-drawn scale with a pencil arrow that slides to the value. */
function Gauge({
  value,
  min,
  max,
  bands,
  ends,
}: {
  value: number;
  min: number;
  max: number;
  bands: { to: number; label: string; color: string }[];
  ends?: [string, string];
}) {
  const entered = useEntered();
  const span = max - min;
  const segments = bands.map((b, i) => {
    const from = i === 0 ? min : Math.min(bands[i - 1].to, max);
    return { ...b, width: ((Math.min(b.to, max) - from) / span) * 100 };
  });
  const left = `${((Math.min(Math.max(value, min), max) - min) / span) * 100}%`;
  return (
    <div className="pt-[2.1em]">
      <div className="relative">
        <div className="flex h-[0.8em] overflow-hidden border-[1.5px]" style={{ borderColor: INK, borderRadius: HAND_SMALL }}>
          {segments.map((s) => (
            <div key={s.label} style={{ width: `${s.width}%`, background: s.color }} />
          ))}
        </div>
        <div className="absolute -top-[2.1em] -translate-x-1/2 text-center transition-[left] duration-1000 ease-[cubic-bezier(.22,1,.36,1)]" style={{ left: entered ? left : "0%" }}>
          <span className="block text-[1em] leading-none font-bold">{value}</span>
          <svg viewBox="0 0 12 14" className="mx-auto h-[1em] w-[0.8em]" aria-hidden>
            <path d="M6 1 L6 12 M2 8 L6 12.5 L10 8" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div className="mt-[0.3em] flex text-[0.78em]" style={{ color: INK_SOFT }}>
        {segments.map((s) => (
          <span key={s.label} className="truncate text-center" style={{ width: `${s.width}%` }}>
            {s.label}
          </span>
        ))}
      </div>
      {ends && (
        <div className="flex justify-between text-[0.72em]" style={{ color: INK_SOFT }}>
          <span>← {ends[0]}</span>
          <span>{ends[1]} →</span>
        </div>
      )}
    </div>
  );
}

/** A hand-drawn box. */
function Box({ children, className, style, i = 0 }: { children: ReactNode; className?: string; style?: CSSProperties; i?: number }) {
  return (
    <Reveal i={i} className={cn("border-2 bg-white/55 p-[0.9em]", className)} style={{ borderColor: `${INK}cc`, borderRadius: HAND, ...style }}>
      {children}
    </Reveal>
  );
}

/** A score written large and circled in red pen. */
function CircledScore({ value, shape }: { value: number; shape: string }) {
  return (
    <span className="inline-flex min-w-[2em] items-center justify-center border-2 px-[0.35em] text-[2.4em] leading-[1.15] font-bold" style={{ borderColor: "#c2410c", borderRadius: shape }}>
      <CountUp value={value} />
    </span>
  );
}

function OverviewPage({
  student,
  assessment,
  scoreLabel,
  scoreMark,
  vac,
  vacRecorded,
  counts,
  areaCount,
  concerns,
  onJump,
  onSeeAll,
  onStart,
  comments,
  facts,
}: {
  student: PresentationStudent;
  assessment: SocialAssessmentRow;
  scoreLabel: string;
  scoreMark: string;
  vac: ReturnType<typeof buildVac>;
  vacRecorded: boolean;
  counts: Record<Need, number>;
  areaCount: number;
  concerns: Located[];
  onJump: (l: Located) => void;
  onSeeAll: () => void;
  onStart: () => void;
  comments: string | null;
  facts: { label: string; value: string }[];
}) {
  const score = assessment.final_score ?? 0;
  const shown = concerns.slice(0, 6);
  return (
    <div className="grid items-start gap-[1.6em] lg:grid-cols-[minmax(0,3.6fr)_minmax(0,8fr)]">
      {/* Who */}
      <div className="space-y-[1.1em]">
        <Reveal>
          <Polaroid student={student} size="w-full aspect-[4/5] max-h-[36vh]" />
        </Reveal>
        {student.facts.length > 0 && (
          <Reveal i={1}>
            <ul className="space-y-[0.15em]">
              {student.facts.map((f) => {
                const Icon = FACT_ICON[f.kind];
                return (
                  <li key={f.kind} className="flex items-center gap-[0.5em]">
                    <Icon className="size-[1em] shrink-0" strokeWidth={2} /> {f.value}
                  </li>
                );
              })}
            </ul>
          </Reveal>
        )}
        {(comments || facts.length > 0) && (
          <Reveal i={2}>
            <Sticky color="#fff3a6" tilt={1.2}>
              <p className="flex items-center gap-[0.35em] text-[0.82em] font-bold" style={{ color: INK_SOFT }}>
                <Quote className="size-[1em]" /> Home visitor&apos;s note
              </p>
              <p className={cn("mt-[0.2em] line-clamp-4 text-[1.05em] leading-snug whitespace-pre-line", !comments && "italic opacity-70")}>
                {comments ?? "No overall comment was written."}
              </p>
              {facts.length > 0 && (
                <p className="mt-[0.4em] text-[0.82em]">
                  {facts.map((f, k) => (
                    <span key={f.label}>
                      {k > 0 && " · "}
                      {f.label}: <b>{f.value}</b>
                    </span>
                  ))}
                </p>
              )}
            </Sticky>
          </Reveal>
        )}
      </div>

      {/* At a glance */}
      <div className="space-y-[1.1em]">
        <Reveal i={1} className="flex flex-wrap items-end justify-between gap-[1em]">
          <div>
            <p className="text-[0.85em]" style={{ color: INK_SOFT }}>
              Home visit #{assessment.visit_number}
              {assessment.visit_date ? ` · ${assessment.visit_date}` : ""}
              {assessment.visitor_name ? ` · by ${assessment.visitor_name}` : ""}
            </p>
            <h2>
              <Title className="text-[3em]">
                Result: <Mark color={scoreMark}>{scoreLabel}</Mark>
              </Title>
            </h2>
            <p className="mt-[0.25em]">
              {counts.high + counts.medium + counts.low > 0
                ? `${counts.high} concern${counts.high === 1 ? "" : "s"}, ${counts.medium} to watch and ${counts.low} strength${counts.low === 1 ? "" : "s"} across ${areaCount} area${areaCount === 1 ? "" : "s"}.`
                : `${areaCount} area${areaCount === 1 ? "" : "s"} recorded.`}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStart();
            }}
            className="inline-flex items-center gap-[0.3em] border-2 bg-white/70 px-[0.9em] py-[0.25em] font-bold transition-transform hover:-rotate-1 hover:scale-105"
            style={{ borderColor: INK, borderRadius: HAND_SMALL }}
          >
            Turn the page <ChevronRight className="size-[1.1em]" />
          </button>
        </Reveal>
        <Reveal i={2}>
          <NeedBalance counts={counts} />
        </Reveal>

        <div className="grid gap-[1.1em] sm:grid-cols-2">
          <Box i={3}>
            <p className="flex items-center gap-[0.4em] text-[0.9em] font-bold">
              <House className="size-[1.1em]" /> Poverty score
            </p>
            <div className="mt-[0.2em] flex flex-wrap items-center gap-[0.5em]">
              <CircledScore value={score} shape="50% 45% 52% 48% / 55% 50% 45% 50%" />
              <span style={{ color: INK_SOFT }}>/ {POVERTY_MAX}</span>
              <Mark color={scoreMark} className="font-bold">
                {scoreLabel}
              </Mark>
            </div>
            <p className="mt-[0.25em] text-[0.82em]" style={{ color: INK_SOFT }}>
              Lower score = poorer household
            </p>
            <Gauge
              value={score}
              min={0}
              max={POVERTY_MAX}
              ends={["Poorer", "Better off"]}
              bands={[
                { to: 25, label: "Very poor", color: "rgba(74,222,128,0.55)" },
                { to: 40, label: "Poor", color: "rgba(96,165,250,0.55)" },
                { to: FAILED_HOME_VISIT_THRESHOLD, label: "Medium", color: "rgba(251,191,36,0.6)" },
                { to: POVERTY_MAX, label: "Fail", color: "rgba(251,113,133,0.55)" },
              ]}
            />
          </Box>
          <Box i={4}>
            <p className="flex items-center gap-[0.4em] text-[0.9em] font-bold">
              <ListChecks className="size-[1.1em]" /> Vulnerability checklist
            </p>
            {vacRecorded ? (
              <>
                <div className="mt-[0.2em] flex flex-wrap items-center gap-[0.5em]">
                  <CircledScore value={assessment.vac_total_score!} shape="48% 52% 45% 55% / 50% 45% 55% 50%" />
                  <span style={{ color: INK_SOFT }}>/ 36</span>
                  <Mark color={VAC_MARK[vac.tier!]} className="font-bold">
                    {VAC_TIER_LABELS[vac.tier!]}
                  </Mark>
                </div>
                <p className="mt-[0.25em] text-[0.82em]" style={{ color: INK_SOFT }}>
                  Lower score = more vulnerable
                  {vac.answered < vac.total && (
                    <b style={{ color: NEED.medium.ink }}>
                      {" "}
                      · only {vac.answered} of {vac.total} answered
                    </b>
                  )}
                </p>
                <Gauge
                  value={assessment.vac_total_score!}
                  min={12}
                  max={36}
                  ends={["More vulnerable", "Less vulnerable"]}
                  bands={[
                    { to: 18, label: "High", color: "rgba(251,113,133,0.55)" },
                    { to: 25, label: "Moderate", color: "rgba(251,191,36,0.6)" },
                    { to: 36, label: "Low", color: "rgba(74,222,128,0.55)" },
                  ]}
                />
              </>
            ) : (
              <div className="flex min-h-[7em] flex-col items-center justify-center gap-[0.3em] text-center">
                <ClipboardX className="size-[2em]" style={{ color: INK_SOFT }} strokeWidth={1.6} />
                <Title className="text-[1.8em]">Not filled in</Title>
                <p className="text-[0.85em]" style={{ color: INK_SOFT }}>
                  The checklist was not answered on this visit, so there is no vulnerability score.
                </p>
              </div>
            )}
          </Box>
        </div>

        {/* Key concerns as sticky notes */}
        <Reveal i={5}>
          <div className="mb-[0.6em] flex items-baseline justify-between gap-2">
            <p className="flex items-center gap-[0.4em]">
              <AlertTriangle className="size-[1.2em] self-center" style={{ color: NEED.high.ink }} strokeWidth={2.2} />
              <Title className="text-[2em]">Key concerns</Title>
              {concerns.length > 0 && <span style={{ color: INK_SOFT }}>({concerns.length})</span>}
            </p>
            {concerns.length > 0 && (
              <span className="text-[0.82em]" style={{ color: INK_SOFT }}>
                tap a note to open it
              </span>
            )}
          </div>
          {concerns.length === 0 ? (
            <Sticky color={NEED.low.note} tilt={-0.8} className="flex items-center gap-[0.7em]">
              <ShieldCheck className="size-[2em] shrink-0" style={{ color: NEED.low.ink }} />
              <div>
                <p className="font-bold">No serious concerns recorded</p>
                <p className="text-[0.85em]">None of the answers on this visit were marked as a high need.</p>
              </div>
            </Sticky>
          ) : (
            <div className="grid gap-[0.8em] sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((c, k) => (
                <Reveal key={`${c.section}-${c.label}`} i={6 + k}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJump(c);
                    }}
                    className="block h-full w-full text-left transition-transform duration-200 hover:scale-[1.04]"
                    title={`${c.section}: ${c.value}`}
                  >
                    <Sticky color={NEED.high.note} tilt={k % 3 === 0 ? -1.4 : k % 3 === 1 ? 1 : -0.4} className="h-full">
                      <span className="flex items-start gap-[0.5em]">
                        <c.icon className="mt-[0.15em] size-[1.1em] shrink-0" style={{ color: NEED.high.ink }} strokeWidth={2.2} />
                        <span className="min-w-0">
                          <span className="block truncate leading-tight font-bold">{c.label}</span>
                          <span className="block truncate text-[0.9em]">{c.value}</span>
                        </span>
                      </span>
                    </Sticky>
                  </button>
                </Reveal>
              ))}
              {concerns.length > shown.length && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeeAll();
                  }}
                  className="self-center text-left font-bold underline decoration-wavy underline-offset-4"
                >
                  + {concerns.length - shown.length} more on the last page →
                </button>
              )}
            </div>
          )}
        </Reveal>
      </div>
    </div>
  );
}

/** Section page: one hand-drawn card per answer, marked by need; click to spotlight. */
function SectionPage({
  slide,
  number,
  of,
  student,
  spot,
  onSpot,
}: {
  slide: SectionSlide;
  number: number;
  of: number;
  student: PresentationStudent;
  spot: number | null;
  onSpot: (i: number | null) => void;
}) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const r of slide.rows) if (r.need) counts[r.need] += 1;
  const many = slide.rows.length > 6;

  return (
    <div className="flex items-center gap-[2em]">
      <Reveal className="hidden w-[11em] shrink-0 lg:block">
        <Polaroid student={student} tilt={-3} size="w-full aspect-[4/5]" />
      </Reveal>
      <section className="min-w-0 flex-1">
        <PageTitle icon={slide.icon} title={slide.title} kicker={`Section ${number} of ${of}`} right={<NeedBalance counts={counts} />} />
        <div className={cn("grid", many ? "gap-[0.8em] md:grid-cols-2 xl:grid-cols-3" : "gap-[1em] md:grid-cols-2")}>
          {slide.rows.map((r, i) => {
            const n = r.need ? NEED[r.need] : null;
            const long = r.value.length + (r.note?.length ?? 0) > 60;
            const active = spot === i;
            const dimmed = spot != null && !active;
            const Icon = n?.icon ?? Info;
            return (
              <Reveal key={r.label} i={i + 1} className={cn(long && "md:col-span-2")}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSpot(active ? null : i);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "flex h-full w-full items-start gap-[0.65em] border-2 bg-white/55 text-left transition-[transform,box-shadow,opacity,filter] duration-300 hover:-rotate-[0.4deg] focus-visible:outline-2 focus-visible:outline-offset-2",
                    many ? "p-[0.7em]" : "p-[0.9em]",
                    active && "relative z-10 scale-[1.04] bg-white shadow-[0_16px_30px_-14px_rgba(60,40,10,0.5)]",
                    dimmed && "opacity-30 blur-[0.5px]",
                  )}
                  style={{ borderColor: n ? n.ink : `${INK}88`, borderRadius: HAND }}
                >
                  <Icon className="mt-[0.15em] size-[1.3em] shrink-0" style={{ color: n?.ink ?? INK_SOFT }} strokeWidth={2.2} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-[0.6em]">
                      <span className="text-[0.85em]" style={{ color: INK_SOFT }}>
                        {r.label}
                      </span>
                      {r.need && <NeedTag need={r.need} />}
                    </span>
                    <span className={cn("mt-[0.1em] block leading-snug", r.noteOnly ? "italic" : "font-bold", active ? "text-[1.55em]" : many ? "text-[1.12em]" : "text-[1.25em]")}>
                      {n && !r.noteOnly ? <Mark color={n.mark}>{r.value}</Mark> : r.value}
                    </span>
                    {r.note && (
                      <span className={cn("mt-[0.35em] flex gap-[0.4em] leading-snug", active ? "text-[1.12em]" : "text-[0.92em]")} style={{ color: INK_SOFT }}>
                        <Quote className="mt-[0.18em] size-[0.9em] shrink-0" aria-label="Visitor's note" />
                        {r.note}
                      </span>
                    )}
                  </span>
                </button>
              </Reveal>
            );
          })}
        </div>
        <Reveal i={slide.rows.length + 2}>
          <p className="mt-[1em] flex items-center justify-center gap-[0.4em] text-[0.85em]" style={{ color: INK_SOFT }}>
            <MousePointerClick className="size-[1.1em]" /> tap a card to spotlight it for discussion
          </p>
        </Reveal>
      </section>
    </div>
  );
}

/**
 * Last page: the key figures, the balance of concerns vs. strengths, the
 * findings by area (most concerns first, strengths on one line), and the home
 * visitor's note.
 */
function SummaryPage({
  located,
  counts,
  areas,
  score,
  scoreLabel,
  scoreMark,
  vacScore,
  vacLabel,
  vacMark,
  onJump,
  onArea,
  comments,
  facts,
}: {
  located: Located[];
  counts: Record<Need, number>;
  areas: { title: string; icon: LucideIcon; slide: number; total: number }[];
  score: number;
  scoreLabel: string;
  scoreMark: string;
  vacScore: number | null;
  vacLabel: string | null;
  vacMark: string;
  onJump: (l: Located) => void;
  onArea: (slide: number) => void;
  comments: string | null;
  facts: { label: string; value: string }[];
}) {
  const rows = areas
    .map((a) => {
      const items = located.filter((l) => l.slide === a.slide);
      return { ...a, high: items.filter((l) => l.need === "high"), medium: items.filter((l) => l.need === "medium"), low: items.filter((l) => l.need === "low") };
    })
    .filter((r) => r.high.length + r.medium.length + r.low.length > 0)
    // Areas with the most concerns first, so the discussion starts where it matters.
    .sort((a, b) => b.high.length - a.high.length || b.medium.length - a.medium.length);

  const figure = (i: number, label: string, icon: LucideIcon, value: ReactNode, sub: ReactNode, color = INK) => {
    const Icon = icon;
    return (
      <Box i={i} className="px-[0.9em] py-[0.6em]">
        <p className="flex items-center gap-[0.35em] text-[0.85em] font-bold" style={{ color }}>
          <Icon className="size-[1.05em]" strokeWidth={2.2} /> {label}
        </p>
        <p className="text-[2.2em] leading-[1.1] font-bold" style={{ color }}>
          {value}
        </p>
        <div className="text-[0.85em]">{sub}</div>
      </Box>
    );
  };

  return (
    <section className="space-y-[1em]">
      <PageTitle icon={ClipboardCheck} title="Summary for the committee" kicker="Last page" right={<NeedBalance counts={counts} />} />

      <div className="grid grid-cols-2 gap-[0.8em] md:grid-cols-5">
        {figure(1, "Poverty score", House, <CountUp value={score} />, <Mark color={scoreMark}>{scoreLabel}</Mark>)}
        {figure(
          2,
          "Vulnerability",
          ListChecks,
          vacScore != null ? (
            <>
              <CountUp value={vacScore} />
              <span className="text-[0.5em]" style={{ color: INK_SOFT }}>
                /36
              </span>
            </>
          ) : (
            "—"
          ),
          vacLabel ? <Mark color={vacMark}>{vacLabel}</Mark> : <span style={{ color: INK_SOFT }}>Not filled in</span>,
        )}
        {NEEDS.map((n, k) => (
          <div key={n} className="contents">
            {figure(3 + k, NEED[n].plural, NEED[n].icon, <CountUp value={counts[n]} />, <Mark color={NEED[n].mark}>{NEED[n].label}</Mark>, NEED[n].ink)}
          </div>
        ))}
      </div>

      {rows.length > 0 && (
        <div className={cn("grid gap-[0.8em]", rows.length > 1 && "lg:grid-cols-2", rows.length > 4 && "2xl:grid-cols-3")}>
          {rows.map((r, k) => {
            const lead: Need = r.high.length ? "high" : r.medium.length ? "medium" : "low";
            return (
              <Box key={r.title} i={6 + k} className="p-[0.75em]" style={{ borderColor: NEED[lead].ink }}>
                <div className="mb-[0.3em] flex flex-wrap items-center justify-between gap-[0.5em]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onArea(r.slide);
                    }}
                    className="flex items-center gap-[0.4em] text-left hover:underline"
                    title="Open this section"
                  >
                    <r.icon className="size-[1.2em]" strokeWidth={2} />
                    <Title className="text-[1.6em]">{r.title}</Title>
                  </button>
                  <span className="flex gap-[0.6em] text-[0.85em] font-bold">
                    {NEEDS.map((n) => {
                      if (!r[n].length) return null;
                      const I = NEED[n].icon;
                      return (
                        <span key={n} className="inline-flex items-center gap-[0.2em]" style={{ color: NEED[n].ink }} title={`${r[n].length} ${NEED[n].plural.toLowerCase()}`}>
                          <I className="size-[1em]" strokeWidth={2.4} />
                          {r[n].length}
                        </span>
                      );
                    })}
                  </span>
                </div>
                <ul className="space-y-[0.1em] text-[0.98em]">
                  {[...r.high, ...r.medium].map((l) => {
                    const N = NEED[l.need!];
                    return (
                      <li key={`${l.section}-${l.label}`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onJump(l);
                          }}
                          className="flex w-full items-start gap-[0.4em] text-left leading-snug hover:underline"
                          title="Open this answer"
                        >
                          <N.icon className="mt-[0.2em] size-[1em] shrink-0" style={{ color: N.ink }} strokeWidth={2.4} aria-label={N.label} />
                          <span>
                            <b>{l.label}</b>: <Mark color={N.mark}>{l.value}</Mark>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {r.low.length > 0 && (
                  <p className="mt-[0.2em] flex items-start gap-[0.4em] text-[0.9em] leading-snug" style={{ color: INK_SOFT }}>
                    <CheckCircle2 className="mt-[0.2em] size-[1em] shrink-0" style={{ color: NEED.low.ink }} strokeWidth={2.4} aria-label="OK" />
                    <span>
                      <b style={{ color: NEED.low.ink }}>OK:</b>{" "}
                      {r.low.map((l, j) => (
                        <span key={l.label}>
                          {j > 0 && ", "}
                          <button
                            type="button"
                            className="hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJump(l);
                            }}
                          >
                            {l.label}
                          </button>
                        </span>
                      ))}
                    </span>
                  </p>
                )}
              </Box>
            );
          })}
        </div>
      )}

      {(comments || facts.length > 0) && (
        <Reveal i={6 + rows.length}>
          <Sticky color="#fff3a6" tilt={-0.6} className="flex flex-wrap items-start justify-between gap-[1em]">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-[0.35em] text-[0.85em] font-bold" style={{ color: INK_SOFT }}>
                <Quote className="size-[1em]" /> Home visitor&apos;s overall comment
              </p>
              <p className={cn("text-[1.05em] leading-snug whitespace-pre-line", !comments && "italic opacity-70")}>{comments ?? "No overall comment was written."}</p>
            </div>
            {facts.length > 0 && (
              <dl className="text-[0.9em]">
                {facts.map((f) => (
                  <div key={f.label} className="flex gap-[0.3em]">
                    <dt style={{ color: INK_SOFT }}>{f.label}:</dt>
                    <dd className="font-bold">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Sticky>
        </Reveal>
      )}
    </section>
  );
}
