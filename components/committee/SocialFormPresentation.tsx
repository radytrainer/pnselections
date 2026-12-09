"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
import {
  CATEGORY_BADGE_CLASSES,
  CATEGORY_LABELS,
  FAILED_HOME_VISIT_THRESHOLD,
  isFailedHomeVisit,
  VAC_TIER_BADGE_CLASSES,
  VAC_TIER_LABELS,
  type SocialFormCategory,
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

type SectionSlide = { kind: "section"; title: string; icon: LucideIcon; rows: Row[]; badge?: ReactNode };
type Slide =
  | { kind: "overview"; title: string; icon: LucideIcon }
  | SectionSlide
  | { kind: "summary"; title: string; icon: LucideIcon };

/** A row with where it lives, so summary/overview items can jump to it. */
type Located = Row & { section: string; icon: LucideIcon; slide: number; row: number };

/** Need → look. Status colors always come with an icon and a word (never color alone). */
const NEED: Record<Need, { label: string; plural: string; icon: LucideIcon; tile: string; pill: string; bar: string; dot: string; text: string }> = {
  high: {
    label: "Concern",
    plural: "Concerns",
    icon: AlertTriangle,
    tile: "border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-500/10",
    pill: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
    bar: "bg-rose-500",
    dot: "bg-rose-500 text-white",
    text: "text-rose-600 dark:text-rose-400",
  },
  medium: {
    label: "Watch",
    plural: "To watch",
    icon: AlertCircle,
    tile: "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10",
    pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
    bar: "bg-amber-400",
    dot: "bg-amber-400 text-white",
    text: "text-amber-600 dark:text-amber-400",
  },
  low: {
    label: "OK",
    plural: "Strengths",
    icon: CheckCircle2,
    tile: "border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10",
    pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    bar: "bg-emerald-500",
    dot: "bg-emerald-500 text-white",
    text: "text-emerald-600 dark:text-emerald-400",
  },
};
const NEEDS: Need[] = ["high", "medium", "low"];

const FACT_ICON: Record<PresentationFact["kind"], LucideIcon> = { gender: UserRound, age: Cake, province: MapPin, school: School };

/** The household's poverty category as a banner tone (the badge colors are shared with the rest of the app). */
const VERDICT_TONE: Record<SocialFormCategory | "failed", { ring: string; icon: string; glow: string }> = {
  very_poor: { ring: "border-emerald-200 dark:border-emerald-500/30", icon: "from-emerald-500 to-teal-500", glow: "bg-emerald-400/20" },
  poor: { ring: "border-sky-200 dark:border-sky-500/30", icon: "from-sky-500 to-blue-600", glow: "bg-sky-400/20" },
  medium: { ring: "border-amber-200 dark:border-amber-500/30", icon: "from-amber-400 to-orange-500", glow: "bg-amber-400/20" },
  relatively_well_off: { ring: "border-slate-200 dark:border-slate-500/30", icon: "from-slate-400 to-slate-600", glow: "bg-slate-400/20" },
  failed: { ring: "border-rose-200 dark:border-rose-500/30", icon: "from-rose-500 to-red-600", glow: "bg-rose-400/20" },
};

/** Text-size steps for the A− / A+ buttons (multiplies the slide's base size). */
const SCALES = [0.85, 1, 1.15, 1.3, 1.5];
/** Smallest automatic shrink when a slide doesn't fit; below that the slide scrolls. */
const MIN_FIT = 0.6;
/** Base slide text size (everything on a slide is sized in em from this). */
const slideFont = (scale: number) => `calc(clamp(13px, 0.8vw + 0.45vh, 19px) * ${scale})`;
/** Max poverty score on the gauge. */
const POVERTY_MAX = 60;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Fades/slides a block in, `i` steps after the slide appears (staggered entrance). */
function Reveal({ i = 0, className, style, children }: { i?: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div
      className={cn("motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3", className)}
      // animation-duration, not a duration-* class: that would also make font-size transition and break the fit-to-screen measuring.
      style={{ animationDuration: "500ms", animationDelay: `${Math.min(i, 14) * 60}ms`, animationFillMode: "both", ...style }}
    >
      {children}
    </div>
  );
}

/** Counts up from 0 to the value when it first shows (instant with reduced motion). */
function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{Number.isInteger(value) ? Math.round(shown) : shown.toFixed(1)}</>;
}

/** True one frame after mount, so CSS transitions can animate from their start state. */
function useEntered() {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  return entered;
}

/**
 * Full-screen, step-by-step view of one home visit for the selection
 * committee (projector/TV): an overview (who, the household's verdict, both
 * scores, key concerns, the visitor's comment), one Social Form section per
 * slide as colour-coded cards, and a closing summary. Click a card to
 * spotlight it; arrows, swipe or the section bar to move.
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
  /** Direction of the last move, for the slide-in animation. */
  const [dir, setDir] = useState<1 | -1>(1);
  const [scaleIdx, setScaleIdx] = useState(1);
  /** Spotlighted card on the current slide (row index), or null. */
  const [spot, setSpot] = useState<number | null>(null);

  const category = assessment.category as SocialFormCategory;
  const failed = isFailedHomeVisit(assessment.final_score ?? 0, assessment.manual_failed);
  const scoreLabel = failed ? "Failed Home Visit" : CATEGORY_LABELS[category];
  const scoreClass = failed ? "bg-red-100 text-red-700" : CATEGORY_BADGE_CLASSES[category];
  const vac = useMemo(() => buildVac(assessment), [assessment]);
  // A checklist with nothing answered has no meaningful score (0/36 would read as "high vulnerability").
  const vacRecorded = !!vac.tier && vac.answered > 0 && assessment.vac_total_score != null;

  const slides = useMemo<Slide[]>(() => {
    const list: Slide[] = [{ kind: "overview", title: "Overview", icon: UserRound }];
    if (vac.rows.length) {
      list.push({
        kind: "section",
        title: "Vulnerability Checklist",
        icon: ListChecks,
        rows: vac.rows,
        badge: vacRecorded ? (
          <span className={cn("rounded-full px-[0.75em] py-[0.25em] text-[0.85em] font-medium", VAC_TIER_BADGE_CLASSES[vac.tier!])}>
            {assessment.vac_total_score}/36 · {VAC_TIER_LABELS[vac.tier!]}
            {vac.answered < vac.total ? ` · ${vac.answered}/${vac.total} answered` : ""}
          </span>
        ) : undefined,
      });
    }
    for (const sec of buildSections(assessment)) {
      if (sec.rows.length) list.push({ kind: "section", title: sec.title, icon: sec.icon, rows: sec.rows });
    }
    list.push({ kind: "summary", title: "Summary", icon: ClipboardCheck });
    return list;
  }, [assessment, vac, vacRecorded]);

  /** Every need-tagged answer, with its slide/row, for the overview cards and the summary. */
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

  const last = slides.length - 1;
  const go = useCallback(
    (i: number, spotlight: number | null = null) => {
      const next = Math.max(0, Math.min(last, i));
      setDir(next >= index ? 1 : -1);
      setIndex(next);
      setSpot(spotlight);
    },
    [last, index],
  );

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

  const slide = slides[index];
  const comments = assessment.visitor_comments?.trim() || null;
  const facts = [
    { label: "Poverty certificate", value: assessment.poverty_certificate ?? "" },
    { label: "Distance from town", value: assessment.distance_from_town ?? "" },
  ].filter((f) => f.value);
  // Areas in slide order, for the summary.
  const areas = slides.flatMap((s, i) => (s.kind === "section" ? [{ title: s.title, icon: s.icon, slide: i, total: s.rows.length }] : []));
  const sectionNo = slide.kind === "section" ? areas.findIndex((a) => a.slide === index) + 1 : 0;

  // ---- Fit to screen: shrink the text (everything is sized in em) until the slide fits without scrolling.
  const mainRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState("");
  const [tick, setTick] = useState(0);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const onResize = () => setViewport(`${window.innerWidth}x${window.innerHeight}`);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    // A photo finishing loading changes the slide's height: fit again.
    const c = contentRef.current;
    if (!c) return;
    const onLoad = () => setTick((t) => t + 1);
    c.addEventListener("load", onLoad, true);
    return () => c.removeEventListener("load", onLoad, true);
  }, [index]);
  useLayoutEffect(() => {
    // Largest size (≤ the chosen A size) that fits, found by trying sizes before paint.
    const m = mainRef.current;
    const c = contentRef.current;
    if (!m || !c) return;
    const cs = getComputedStyle(m);
    const avail = m.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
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

  const view = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Social form presentation — ${student.name}`}
      className="fixed inset-0 z-[200] flex flex-col overflow-hidden bg-slate-50 text-foreground dark:bg-background"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 60) go(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      {/* Soft background shapes */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 size-[34rem] rounded-full bg-primary/[0.07] blur-3xl" />
        <div className="absolute -right-40 -bottom-48 size-[38rem] rounded-full bg-sky-400/[0.08] blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-[0.12]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.35) 1px, transparent 0)", backgroundSize: "28px 28px" }}
        />
      </div>

      {/* Top bar */}
      <header className="relative z-10 flex items-center gap-3 border-b bg-background/85 px-4 py-2.5 backdrop-blur sm:px-6">
        <StudentAvatar photoPath={student.photoPath} initials={student.initials} size="size-10" className="ring-2 ring-primary/15" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-semibold">{student.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            Home visit #{assessment.visit_number}
            {assessment.visit_date ? ` · ${assessment.visit_date}` : ""}
            {assessment.visitor_name ? ` · by ${assessment.visitor_name}` : ""}
          </p>
        </div>
        {/* Where we are */}
        <div className="mx-auto hidden min-w-0 items-center gap-2 rounded-full border bg-background px-3 py-1 text-sm shadow-sm lg:flex">
          <slide.icon className="size-4 text-primary" />
          <span className="truncate font-medium">{slide.title}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {index + 1} / {slides.length}
          </span>
        </div>
        <div className="ml-auto hidden items-center gap-2 md:flex lg:ml-0">
          <span className={cn("rounded-full px-3 py-1 text-sm font-medium", scoreClass)}>
            {assessment.final_score} pts · {scoreLabel}
          </span>
          {concerns.length > 0 && (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium", NEED.high.pill)}>
              <AlertTriangle className="size-3.5" /> {concerns.length} concern{concerns.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="flex items-center rounded-lg border bg-background max-md:ml-auto">
          <Button variant="ghost" size="icon-sm" onClick={() => setScaleIdx((s) => Math.max(0, s - 1))} disabled={scaleIdx === 0} aria-label="Smaller text">
            <Minus />
          </Button>
          <span className="px-1 text-xs text-muted-foreground select-none">A</span>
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

      {/* Step progress: one segment per slide */}
      <div className="relative z-10 flex gap-1 bg-background/60 px-4 py-1.5 sm:px-6" aria-hidden>
        {slides.map((s, i) => (
          <div key={s.title} className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full bg-primary transition-transform duration-500 ease-out", i <= index ? "scale-x-100" : "scale-x-0")} style={{ transformOrigin: "left" }} />
          </div>
        ))}
      </div>

      {/* Slide */}
      <main
        ref={mainRef}
        className="relative z-[1] flex min-h-0 flex-1 items-center gap-[2vw] overflow-y-auto px-4 py-5 sm:px-20"
        onClick={() => spot != null && setSpot(null)}
      >
        {/* The student's face on every section slide (the overview shows it large; the summary needs the width). */}
        {slide.kind === "section" && (
          <aside className="hidden w-[clamp(150px,13vw,240px)] shrink-0 self-center lg:block" aria-label="Student">
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <StudentAvatar
                photoPath={student.photoPath}
                initials={student.initials}
                shape="square"
                size="w-full aspect-[4/5]"
                displayWidth={320}
                className="rounded-none text-[2.5rem] font-medium"
                zoomable
                alt={student.name}
              />
              <div className="space-y-1.5 p-3 text-center">
                <p className="text-[clamp(14px,1.05vw,18px)] leading-tight font-semibold">{student.name}</p>
                {student.code && <p className="font-mono text-xs text-muted-foreground">{student.code}</p>}
                <p className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", scoreClass)}>
                  {assessment.final_score} pts · {scoreLabel}
                </p>
              </div>
            </div>
          </aside>
        )}
        <div
          key={index}
          ref={contentRef}
          className={cn(
            "m-auto w-full min-w-0 motion-safe:animate-in motion-safe:fade-in",
            dir === 1 ? "motion-safe:slide-in-from-right-8" : "motion-safe:slide-in-from-left-8",
            slide.kind === "summary" ? "max-w-[100rem]" : "max-w-6xl",
          )}
          // The summary gets the full width; other slides stay at a readable line length.
          // No font-size transition: the fit search must measure each size immediately.
          style={{ fontSize: slideFont(SCALES[scaleIdx] * fit), transition: "none", animationDuration: "500ms" }}
        >
          {slide.kind === "overview" && (
            <OverviewSlide
              student={student}
              assessment={assessment}
              failed={failed}
              scoreLabel={scoreLabel}
              scoreClass={scoreClass}
              vac={vac}
              vacRecorded={vacRecorded}
              counts={counts}
              areaCount={areas.length}
              concerns={concerns}
              onJump={(l) => go(l.slide, l.row)}
              onSeeAll={() => go(last)}
              onStart={() => go(1)}
              comments={comments}
              facts={facts}
            />
          )}
          {slide.kind === "section" && <SectionSlideView slide={slide} number={sectionNo} of={areas.length} spot={spot} onSpot={setSpot} />}
          {slide.kind === "summary" && (
            <SummarySlide
              located={located}
              counts={counts}
              areas={areas}
              score={assessment.final_score ?? 0}
              scoreLabel={scoreLabel}
              scoreClass={scoreClass}
              vacScore={vacRecorded ? assessment.vac_total_score : null}
              vacLabel={vacRecorded ? VAC_TIER_LABELS[vac.tier!] : null}
              vacClass={vacRecorded ? VAC_TIER_BADGE_CLASSES[vac.tier!] : ""}
              onJump={(l) => go(l.slide, l.row)}
              onArea={(i) => go(i)}
              comments={comments}
              facts={facts}
            />
          )}
        </div>

        <SideArrow side="left" disabled={index === 0} onClick={() => go(index - 1)} />
        <SideArrow side="right" disabled={index === last} onClick={() => go(index + 1)} />
      </main>

      {/* Section navigator */}
      <footer className="relative z-10 flex items-center gap-2 border-t bg-background/85 px-3 py-2 backdrop-blur sm:px-6">
        <Button variant="outline" size="sm" onClick={() => go(index - 1)} disabled={index === 0} className="sm:hidden" aria-label="Previous">
          <ChevronLeft />
        </Button>
        <nav ref={navRef} className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Sections">
          {slides.map((s, i) => {
            const count = s.kind === "section" ? s.rows.filter((r) => r.need === "high").length : 0;
            const done = i < index;
            return (
              <button
                key={s.title}
                type="button"
                onClick={() => go(i)}
                aria-current={i === index ? "step" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs whitespace-nowrap transition-all duration-200",
                  i === index
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : done
                      ? "text-foreground hover:bg-muted"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {done ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <s.icon className="size-3.5" />}
                {s.title}
                {count > 0 && (
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-full text-[10px] font-semibold",
                      i === index ? "bg-primary-foreground text-primary" : "bg-rose-500 text-white",
                    )}
                    aria-label={`${count} concerns`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground xl:flex">
          <Keyboard className="size-3.5" /> ← → to move · Esc to close
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {index + 1} / {slides.length}
        </span>
        <Button variant="outline" size="sm" onClick={() => go(index + 1)} disabled={index === last} className="sm:hidden" aria-label="Next">
          <ChevronRight />
        </Button>
      </footer>
    </div>
  );

  return createPortal(view, document.body);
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
      aria-label={side === "left" ? "Previous" : "Next"}
      className={cn(
        "fixed top-1/2 z-20 hidden -translate-y-1/2 rounded-full border bg-background/90 p-3 text-muted-foreground shadow-md backdrop-blur transition hover:scale-110 hover:border-primary/40 hover:text-primary disabled:pointer-events-none disabled:opacity-0 sm:block",
        side === "left" ? "left-3" : "right-3",
      )}
    >
      <Icon className="size-6" />
    </button>
  );
}

function NeedPill({ need, className }: { need: Need; className?: string }) {
  const n = NEED[need];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-[0.3em] rounded-full px-[0.55em] py-[0.15em] text-[0.72em] font-medium", n.pill, className)}>
      <n.icon className="size-[1.05em]" />
      {n.label}
    </span>
  );
}

/** Icon in a soft gradient tile — the deck's "illustration" for each section. */
function IconBadge({ icon: Icon, className, gradient = "from-primary to-sky-600" }: { icon: LucideIcon; className?: string; gradient?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-[0.6em] bg-gradient-to-br text-white shadow-sm", gradient, className)}>
      <Icon className="size-[55%]" />
    </span>
  );
}

function SlideTitle({ icon, title, kicker, right }: { icon: LucideIcon; title: string; kicker?: string; right?: ReactNode }) {
  return (
    <Reveal className="mb-[1.1em] flex flex-wrap items-end justify-between gap-[0.8em]">
      <div className="flex items-center gap-[0.75em]">
        <IconBadge icon={icon} className="size-[2.6em]" />
        <div>
          {kicker && <p className="text-[0.75em] font-medium tracking-wider text-muted-foreground uppercase">{kicker}</p>}
          <h2 className="text-[1.6em] leading-tight font-semibold tracking-tight">{title}</h2>
        </div>
      </div>
      {right}
    </Reveal>
  );
}

/** Concerns / to watch / strengths on one bar (grows in), with counts. */
function NeedBalance({ counts, className }: { counts: Record<Need, number>; className?: string }) {
  const entered = useEntered();
  const total = counts.high + counts.medium + counts.low;
  if (!total) return null;
  return (
    <div className={cn("min-w-[16em]", className)}>
      <div className="flex h-[0.6em] gap-[2px] overflow-hidden rounded-full bg-muted">
        {NEEDS.map((n) =>
          counts[n] ? (
            <div
              key={n}
              className={cn("h-full transition-[width] duration-700 ease-out", NEED[n].bar)}
              style={{ width: entered ? `${(counts[n] / total) * 100}%` : "0%" }}
            />
          ) : null,
        )}
      </div>
      <div className="mt-[0.4em] flex flex-wrap gap-x-[1em] gap-y-[0.2em] text-[0.8em]">
        {NEEDS.map((n) => {
          const N = NEED[n];
          return (
            <span key={n} className="inline-flex items-center gap-[0.3em] text-muted-foreground">
              <N.icon className={cn("size-[1em]", N.text)} />
              <span className="font-semibold text-foreground tabular-nums">{counts[n]}</span> {N.plural.toLowerCase()}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Section slide: one card per answer, colour-coded by need; click to spotlight. */
function SectionSlideView({ slide, number, of, spot, onSpot }: { slide: SectionSlide; number: number; of: number; spot: number | null; onSpot: (i: number | null) => void }) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const r of slide.rows) if (r.need) counts[r.need] += 1;
  const many = slide.rows.length > 6;

  return (
    <section>
      <SlideTitle
        icon={slide.icon}
        title={slide.title}
        kicker={`Section ${number} of ${of}`}
        right={
          <div className="flex flex-col items-end gap-[0.5em]">
            {slide.badge}
            <NeedBalance counts={counts} />
          </div>
        }
      />
      <div className={cn("grid", many ? "gap-[0.65em] md:grid-cols-2 xl:grid-cols-3" : "gap-[0.8em] md:grid-cols-2")}>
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
                  "group relative flex h-full w-full items-start gap-[0.75em] overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-[transform,box-shadow,opacity,filter] duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  many ? "p-[0.75em]" : "p-[0.95em]",
                  n?.tile,
                  active && "relative z-10 scale-[1.03] shadow-xl ring-2 ring-primary",
                  dimmed && "opacity-30 saturate-50",
                )}
              >
                <span className={cn("flex size-[2em] shrink-0 items-center justify-center rounded-full", n ? n.dot : "bg-muted text-muted-foreground")}>
                  <Icon className="size-[1.05em]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-[0.6em]">
                    <span className="text-[0.75em] font-medium tracking-wide text-muted-foreground uppercase">{r.label}</span>
                    {r.need && <NeedPill need={r.need} />}
                  </span>
                  <span
                    className={cn(
                      "mt-[0.15em] block leading-snug",
                      r.noteOnly ? "font-normal italic" : "font-semibold",
                      active ? "text-[1.45em]" : many ? "text-[1.05em]" : "text-[1.15em]",
                    )}
                  >
                    {r.value}
                  </span>
                  {r.note && (
                    <span className={cn("mt-[0.45em] flex gap-[0.4em] border-t border-current/10 pt-[0.45em] leading-snug text-muted-foreground italic", active ? "text-[1.1em]" : "text-[0.88em]")}>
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
        <p className="mt-[1.1em] flex items-center justify-center gap-[0.4em] text-[0.8em] text-muted-foreground">
          <MousePointerClick className="size-[1.1em]" /> Click a card to spotlight it for discussion
        </p>
      </Reveal>
    </section>
  );
}

/** Horizontal scale with labelled bands and a marker that slides to the value. */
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
  bands: { to: number; label: string; className: string }[];
  /** Words under the two ends, e.g. ["Poorer", "Better off"]. */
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
    <div className="pt-[2.2em]">
      <div className="relative">
        <div className="flex h-[0.75em] gap-[2px] overflow-hidden rounded-full">
          {segments.map((s) => (
            <div key={s.label} className={s.className} style={{ width: `${s.width}%` }} />
          ))}
        </div>
        <div
          className="absolute -top-[2.2em] -translate-x-1/2 text-center transition-[left] duration-1000 ease-[cubic-bezier(.22,1,.36,1)]"
          style={{ left: entered ? left : "0%" }}
        >
          <span className="rounded-md bg-foreground px-[0.5em] py-[0.15em] text-[0.85em] font-semibold whitespace-nowrap text-background shadow">{value}</span>
          <div className="mx-auto h-[1.35em] w-[2px] bg-foreground" />
        </div>
      </div>
      <div className="mt-[0.4em] flex text-[0.72em] text-muted-foreground">
        {segments.map((s) => (
          <span key={s.label} className="truncate text-center" style={{ width: `${s.width}%` }}>
            {s.label}
          </span>
        ))}
      </div>
      {ends && (
        <div className="mt-[0.15em] flex justify-between text-[0.68em] text-muted-foreground/80">
          <span>← {ends[0]}</span>
          <span>{ends[1]} →</span>
        </div>
      )}
    </div>
  );
}

function ScoreCard({ title, icon, children, i }: { title: string; icon: LucideIcon; children: ReactNode; i: number }) {
  const Icon = icon;
  return (
    <Reveal i={i} className="rounded-2xl border bg-card p-[1.1em] shadow-sm transition-shadow hover:shadow-md">
      <p className="flex items-center gap-[0.4em] text-[0.75em] font-medium tracking-wide text-muted-foreground uppercase">
        <Icon className="size-[1.15em] text-primary" /> {title}
      </p>
      {children}
    </Reveal>
  );
}

function OverviewSlide({
  student,
  assessment,
  failed,
  scoreLabel,
  scoreClass,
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
  failed: boolean;
  scoreLabel: string;
  scoreClass: string;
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
  const tone = VERDICT_TONE[failed ? "failed" : ((assessment.category as SocialFormCategory) ?? "medium")] ?? VERDICT_TONE.medium;
  const shownConcerns = concerns.slice(0, 6);

  return (
    <div className="grid items-start gap-[1.2em] lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      {/* Who */}
      <Reveal className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="relative">
          <StudentAvatar
            photoPath={student.photoPath}
            initials={student.initials}
            shape="square"
            size="w-full aspect-[4/5] max-h-[40vh]"
            displayWidth={520}
            className="rounded-none text-[3.5em] font-medium"
            zoomable
            alt={student.name}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-[1em] pt-[3em] pb-[0.8em] text-white">
            <h2 className="text-[1.55em] leading-tight font-semibold tracking-tight drop-shadow">{student.name}</h2>
            {student.code && <p className="font-mono text-[0.82em] text-white/80">{student.code}</p>}
          </div>
        </div>
        <div className="space-y-[0.7em] p-[1em]">
          {student.facts.length > 0 && (
            <div className="flex flex-wrap gap-[0.4em]">
              {student.facts.map((f) => {
                const Icon = FACT_ICON[f.kind];
                return (
                  <span key={f.kind} className="inline-flex items-center gap-[0.35em] rounded-full border bg-muted/40 px-[0.65em] py-[0.2em] text-[0.82em]">
                    <Icon className="size-[1em] text-primary" />
                    {f.value}
                  </span>
                );
              })}
            </div>
          )}
          {(comments || facts.length > 0) && (
            <div className="border-t pt-[0.7em]">
              <p className="flex items-center gap-[0.4em] text-[0.72em] font-medium tracking-wide text-muted-foreground uppercase">
                <Quote className="size-[1.1em] text-primary" /> Home visitor&apos;s comment
              </p>
              <p className={cn("mt-[0.25em] line-clamp-4 text-[0.95em] leading-snug whitespace-pre-line", !comments && "text-muted-foreground italic")}>
                {comments ?? "No overall comment was written."}
              </p>
              {facts.length > 0 && (
                <dl className="mt-[0.5em] flex flex-wrap gap-x-[1em] gap-y-[0.2em] text-[0.8em]">
                  {facts.map((f) => (
                    <div key={f.label} className="flex gap-[0.3em]">
                      <dt className="text-muted-foreground">{f.label}:</dt>
                      <dd className="font-medium">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
        </div>
      </Reveal>

      {/* At a glance */}
      <div className="space-y-[1em]">
        {/* Verdict */}
        <Reveal i={1} className={cn("relative overflow-hidden rounded-2xl border bg-card p-[1.2em] shadow-sm", tone.ring)}>
          <div aria-hidden className={cn("absolute -top-[4em] -right-[3em] size-[12em] rounded-full blur-2xl", tone.glow)} />
          <div className="relative flex flex-wrap items-center gap-[1em]">
            <IconBadge icon={failed ? ClipboardX : House} gradient={tone.icon} className="size-[3.4em] rounded-2xl" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.75em] font-medium tracking-wider text-muted-foreground uppercase">Home visit result</p>
              <p className="text-[1.55em] leading-tight font-semibold tracking-tight">{scoreLabel}</p>
              <p className="mt-[0.2em] text-[0.88em] text-muted-foreground">
                {counts.high + counts.medium + counts.low > 0
                  ? `${counts.high} concern${counts.high === 1 ? "" : "s"}, ${counts.medium} to watch and ${counts.low} strength${counts.low === 1 ? "" : "s"} across ${areaCount} area${areaCount === 1 ? "" : "s"}.`
                  : `${areaCount} area${areaCount === 1 ? "" : "s"} recorded.`}
              </p>
            </div>
            <Button size="sm" className="shrink-0" onClick={(e) => (e.stopPropagation(), onStart())}>
              Start walkthrough <ChevronRight />
            </Button>
          </div>
          <NeedBalance counts={counts} className="relative mt-[0.9em]" />
        </Reveal>

        <div className="grid gap-[1em] sm:grid-cols-2">
          <ScoreCard title="Poverty score" icon={House} i={2}>
            <div className="mt-[0.25em] flex flex-wrap items-baseline gap-[0.5em]">
              <span className="text-[2.4em] leading-none font-semibold tabular-nums">
                <CountUp value={score} />
              </span>
              <span className="text-[0.85em] text-muted-foreground">/ {POVERTY_MAX}</span>
              <span className={cn("rounded-full px-[0.7em] py-[0.2em] text-[0.82em] font-medium", scoreClass)}>{scoreLabel}</span>
            </div>
            <p className="mt-[0.3em] text-[0.75em] text-muted-foreground">Lower score = poorer household</p>
            <Gauge
              value={score}
              min={0}
              max={POVERTY_MAX}
              ends={["Poorer", "Better off"]}
              bands={[
                { to: 25, label: "Very poor", className: "bg-emerald-500" },
                { to: 40, label: "Poor", className: "bg-sky-500" },
                { to: FAILED_HOME_VISIT_THRESHOLD, label: "Medium", className: "bg-amber-400" },
                { to: POVERTY_MAX, label: "Fail", className: "bg-rose-400" },
              ]}
            />
          </ScoreCard>
          <ScoreCard title="Vulnerability checklist" icon={ListChecks} i={3}>
            {vacRecorded ? (
              <>
                <div className="mt-[0.25em] flex flex-wrap items-baseline gap-[0.5em]">
                  <span className="text-[2.4em] leading-none font-semibold tabular-nums">
                    <CountUp value={assessment.vac_total_score!} />
                  </span>
                  <span className="text-[0.85em] text-muted-foreground">/ 36</span>
                  <span className={cn("rounded-full px-[0.7em] py-[0.2em] text-[0.82em] font-medium", VAC_TIER_BADGE_CLASSES[vac.tier!])}>
                    {VAC_TIER_LABELS[vac.tier!]}
                  </span>
                </div>
                <p className="mt-[0.3em] text-[0.75em] text-muted-foreground">Lower score = more vulnerable</p>
                {vac.answered < vac.total && (
                  <p className="mt-[0.3em] flex items-center gap-[0.3em] text-[0.75em] font-medium text-amber-700 dark:text-amber-300">
                    <AlertCircle className="size-[1em]" /> Only {vac.answered} of {vac.total} items answered — not fully comparable
                  </p>
                )}
                <Gauge
                  value={assessment.vac_total_score!}
                  min={12}
                  max={36}
                  ends={["More vulnerable", "Less vulnerable"]}
                  bands={[
                    { to: 18, label: "High", className: "bg-rose-500" },
                    { to: 25, label: "Moderate", className: "bg-amber-400" },
                    { to: 36, label: "Low", className: "bg-emerald-500" },
                  ]}
                />
              </>
            ) : (
              <div className="flex h-[calc(100%-1.2em)] min-h-[7em] flex-col items-center justify-center gap-[0.4em] text-center">
                <span className="flex size-[2.6em] items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <ClipboardX className="size-[1.3em]" />
                </span>
                <p className="font-medium">Not filled in</p>
                <p className="text-[0.78em] text-muted-foreground">The checklist was not answered on this visit, so there is no vulnerability score.</p>
              </div>
            )}
          </ScoreCard>
        </div>

        {/* Key concerns */}
        <Reveal i={4} className="rounded-2xl border bg-card p-[1.1em] shadow-sm">
          <div className="mb-[0.7em] flex items-center justify-between gap-2">
            <p className="flex items-center gap-[0.45em] text-[1em] font-semibold">
              <span className={cn("flex size-[1.6em] items-center justify-center rounded-full", NEED.high.dot)}>
                <AlertTriangle className="size-[0.9em]" />
              </span>
              Key concerns
              {concerns.length > 0 && <span className="text-[0.85em] font-normal text-muted-foreground">({concerns.length})</span>}
            </p>
            {concerns.length > 0 && <span className="text-[0.78em] text-muted-foreground">Click one to open it</span>}
          </div>
          {concerns.length === 0 ? (
            <div className="flex items-center gap-[0.8em] rounded-xl bg-emerald-50/70 p-[0.8em] dark:bg-emerald-500/10">
              <span className="flex size-[2.4em] items-center justify-center rounded-full bg-emerald-500 text-white">
                <ShieldCheck className="size-[1.2em]" />
              </span>
              <div>
                <p className="font-medium">No serious concerns recorded</p>
                <p className="text-[0.82em] text-muted-foreground">None of the answers on this visit were marked as a high need.</p>
              </div>
            </div>
          ) : (
            <div className="grid gap-[0.55em] sm:grid-cols-2 xl:grid-cols-3">
              {shownConcerns.map((c, k) => (
                <Reveal key={`${c.section}-${c.label}`} i={5 + k}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJump(c);
                    }}
                    className={cn(
                      "group flex h-full w-full items-start gap-[0.6em] rounded-xl border px-[0.65em] py-[0.5em] text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md",
                      NEED.high.tile,
                    )}
                    title={`${c.section}: ${c.value}`}
                  >
                    <span className="flex size-[2em] shrink-0 items-center justify-center rounded-lg bg-white text-rose-600 shadow-sm dark:bg-rose-500/20 dark:text-rose-300">
                      <c.icon className="size-[1.05em]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold leading-tight">{c.label}</span>
                      <span className="block truncate text-[0.85em] text-muted-foreground">{c.value}</span>
                    </span>
                    <ChevronRight className="mt-[0.4em] size-[1em] shrink-0 text-rose-400 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </Reveal>
              ))}
              {concerns.length > shownConcerns.length && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeeAll();
                  }}
                  className="flex items-center justify-center gap-[0.3em] rounded-xl border border-dashed p-[0.65em] text-[0.9em] font-medium text-primary transition hover:bg-primary/5"
                >
                  +{concerns.length - shownConcerns.length} more in the summary <ChevronRight className="size-[1em]" />
                </button>
              )}
            </div>
          )}
        </Reveal>

      </div>
    </div>
  );
}

/** The home visitor's overall comment as a quote, with the visit facts beside it. */
function VisitorComment({ comments, facts, clamp = false }: { comments: string | null; facts: { label: string; value: string }[]; clamp?: boolean }) {
  return (
    <div className="grid gap-[0.7em] md:grid-cols-[minmax(0,1fr)_auto]">
      <figure className="relative overflow-hidden rounded-2xl border bg-card p-[1.1em] pl-[3.4em] shadow-sm">
        <Quote className="absolute top-[0.9em] left-[1em] size-[1.7em] text-primary/30" aria-hidden />
        <figcaption className="text-[0.75em] font-medium tracking-wide text-muted-foreground uppercase">Home visitor&apos;s overall comment</figcaption>
        <blockquote className={cn("mt-[0.3em] text-[1em] leading-relaxed whitespace-pre-line", clamp && "line-clamp-4", !comments && "text-muted-foreground italic")}>
          {comments ?? "No overall comment was written."}
        </blockquote>
      </figure>
      {facts.length > 0 && (
        <dl className="flex flex-col justify-center gap-[0.5em] rounded-2xl border bg-card px-[1.1em] py-[0.8em] text-[0.9em] shadow-sm">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-[0.8em] text-muted-foreground">{f.label}</dt>
              <dd className="font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * Closing slide for the committee: the key figures in one row, the balance of
 * concerns vs. strengths, the findings grouped by area (most concerns first),
 * and the home visitor's overall comment. Everything fits on one screen.
 */
function SummarySlide({
  located,
  counts,
  areas,
  score,
  scoreLabel,
  scoreClass,
  vacScore,
  vacLabel,
  vacClass,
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
  scoreClass: string;
  vacScore: number | null;
  vacLabel: string | null;
  vacClass: string;
  onJump: (l: Located) => void;
  onArea: (slide: number) => void;
  comments: string | null;
  facts: { label: string; value: string }[];
}) {
  const rows = areas
    .map((a) => {
      const items = located.filter((l) => l.slide === a.slide);
      return {
        ...a,
        high: items.filter((l) => l.need === "high"),
        medium: items.filter((l) => l.need === "medium"),
        low: items.filter((l) => l.need === "low"),
      };
    })
    .filter((r) => r.high.length + r.medium.length + r.low.length > 0)
    // Areas with the most concerns first, so the discussion starts where it matters.
    .sort((a, b) => b.high.length - a.high.length || b.medium.length - a.medium.length);

  const stat = (i: number, label: string, icon: LucideIcon, value: ReactNode, sub: ReactNode, iconClass = "bg-primary/10 text-primary") => {
    const Icon = icon;
    return (
      <Reveal i={i} className="min-w-0 rounded-2xl border bg-card px-[1em] py-[0.8em] shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[0.72em] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
          <span className={cn("flex size-[1.8em] shrink-0 items-center justify-center rounded-full", iconClass)}>
            <Icon className="size-[0.95em]" />
          </span>
        </div>
        <p className="mt-[0.1em] text-[1.9em] leading-none font-semibold tabular-nums">{value}</p>
        <div className="mt-[0.4em] text-[0.8em]">{sub}</div>
      </Reveal>
    );
  };

  const item = (l: Located) => {
    const N = NEED[l.need!];
    return (
      <li key={`${l.section}-${l.label}`} className="break-inside-avoid">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onJump(l);
          }}
          title="Open this answer"
          className="flex w-full items-start gap-[0.45em] rounded-md px-[0.35em] py-[0.18em] text-left leading-snug transition hover:bg-muted/70"
        >
          <N.icon className={cn("mt-[0.2em] size-[0.95em] shrink-0", N.text)} aria-label={N.label} />
          <span>
            <span className="font-medium">{l.label}</span>
            <span className="text-muted-foreground">: {l.value}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <section className="space-y-[1em]">
      <SlideTitle icon={ClipboardCheck} title="Summary for the committee" kicker="Wrap-up" right={<NeedBalance counts={counts} />} />

      <div className="grid grid-cols-2 gap-[0.7em] md:grid-cols-5">
        {stat(1, "Poverty score", House, <CountUp value={score} />, <span className={cn("rounded-full px-[0.6em] py-[0.1em] font-medium", scoreClass)}>{scoreLabel}</span>)}
        {stat(
          2,
          "Vulnerability",
          ListChecks,
          vacScore != null ? (
            <>
              <CountUp value={vacScore} />
              <span className="text-[0.5em] font-medium text-muted-foreground">/36</span>
            </>
          ) : (
            "—"
          ),
          vacLabel ? <span className={cn("rounded-full px-[0.6em] py-[0.1em] font-medium", vacClass)}>{vacLabel}</span> : <span className="text-muted-foreground">Not filled in</span>,
        )}
        {NEEDS.map((n, k) => {
          const N = NEED[n];
          return (
            <div key={n} className="contents">
              {stat(
                3 + k,
                N.plural,
                N.icon,
                <CountUp value={counts[n]} />,
                <span className={cn("inline-flex items-center gap-[0.3em] rounded-full px-[0.6em] py-[0.1em] font-medium", N.pill)}>{N.label}</span>,
                N.dot,
              )}
            </div>
          );
        })}
      </div>

      {rows.length > 0 && (
        <div className={cn("grid gap-[0.7em]", rows.length > 1 && "lg:grid-cols-2", rows.length > 4 && "2xl:grid-cols-3")}>
          {rows.map((r, k) => {
            // Concerns, then points to watch; what's OK goes on one line underneath.
            const shown = [...r.high, ...r.medium];
            const tint = r.high.length ? "border-l-rose-500" : r.medium.length ? "border-l-amber-400" : "border-l-emerald-500";
            return (
              <Reveal key={r.title} i={6 + k} className={cn("rounded-2xl border border-l-[0.3em] bg-card p-[0.8em] shadow-sm", tint)}>
                <div className="mb-[0.4em] flex flex-wrap items-center justify-between gap-[0.5em]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onArea(r.slide);
                    }}
                    className="flex items-center gap-[0.5em] text-left font-semibold transition hover:text-primary"
                    title="Open this section"
                  >
                    <IconBadge icon={r.icon} className="size-[1.7em] rounded-[0.45em]" />
                    {r.title}
                  </button>
                  <div className="flex flex-wrap gap-[0.3em]">
                    {NEEDS.map((n) => {
                      const c = r[n].length;
                      if (!c) return null;
                      const N = NEED[n];
                      return (
                        <span key={n} className={cn("inline-flex items-center gap-[0.25em] rounded-full px-[0.5em] py-[0.05em] text-[0.8em] font-medium tabular-nums", N.pill)} title={`${c} ${N.plural.toLowerCase()}`}>
                          <N.icon className="size-[0.95em]" /> {c}
                        </span>
                      );
                    })}
                  </div>
                </div>
                {shown.length > 0 && <ul className="text-[0.95em]">{shown.map(item)}</ul>}
                {r.low.length > 0 && (
                  <p className="mt-[0.2em] flex items-start gap-[0.45em] px-[0.35em] text-[0.88em] leading-snug text-muted-foreground">
                    <CheckCircle2 className={cn("mt-[0.2em] size-[0.95em] shrink-0", NEED.low.text)} aria-label="OK" />
                    <span>
                      <span className="font-medium text-foreground">OK:</span>{" "}
                      {r.low.map((l, k) => (
                        <span key={l.label}>
                          {k > 0 && ", "}
                          <button
                            type="button"
                            className="hover:text-foreground hover:underline"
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
              </Reveal>
            );
          })}
        </div>
      )}

      {(comments || facts.length > 0) && (
        <Reveal i={6 + rows.length}>
          <VisitorComment comments={comments} facts={facts} />
        </Reveal>
      )}
    </section>
  );
}
