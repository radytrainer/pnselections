"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Camera, Download, ImagePlus, Loader2, Printer, Save, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CARD_CSS,
  CardBack,
  CardFront,
  CardSheets,
  cardSizeVars,
  cardsPerSheet,
  duplexHint,
  sheetCss,
  type CardData,
} from "@/components/student-cards/StudentCard";
import {
  CARD_SIZES,
  CARD_TEMPLATES,
  DEFAULT_BACK_TEXT,
  CUSTOM_LIMITS,
  SIZE_UNITS,
  fromMm,
  resolveSize,
  sizeUnit,
  toMm,
  type SizeUnit,
  LABEL_PATTERN,
  cardId,
  qrText,
  resolveSettings,
  type StudentCardSettings,
} from "@/features/student-cards/content";
import { getCardSettings, getCardStudents, saveCardSettings, type CardStudent } from "@/services/studentCardService";
import { reportPhotoUrl, uploadReportPhoto } from "@/services/annualReportService";
import { listCycles } from "@/services/lookupService";
import { useAuth } from "@/hooks/useAuth";
import { compressImageFile, studentDocumentUrl, uploadStudentPhoto } from "@/lib/storage";
import { qrDataUrl } from "@/lib/qr";

/**
 * Student ID cards for one cycle's Main List (Finalists → Main List →
 * Student cards). A4 landscape sheets of 8 cards with cut marks; the back
 * sheets are mirrored for double-sided printing. Print, "Save as PDF", or
 * print one student's card. Settings and card numbers are saved (0077).
 */
export default function StudentCardsPage() {
  const { cycleId } = useParams<{ cycleId: string }>();
  const { user, loading: authLoading } = useAuth();
  const [cycleName, setCycleName] = useState("");
  const [settings, setSettings] = useState<StudentCardSettings>({});
  const [hasSaved, setHasSaved] = useState(false);
  const [labelDraft, setLabelDraft] = useState("");
  const [students, setStudents] = useState<CardStudent[] | null>(null);
  const [numbering, setNumbering] = useState(false);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [only, setOnly] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [printing, setPrinting] = useState(false);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [sigBusy, setSigBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoTarget = useRef<string | null>(null);
  const sigInput = useRef<HTMLInputElement>(null);
  const printTitle = useRef("");

  const resolved = useMemo(() => resolveSettings(settings), [settings]);
  const size = useMemo(() => resolveSize(resolved), [resolved]);

  const loadNumbers = useCallback(
    async (label: string) => {
      setNumbering(true);
      try {
        setStudents(await getCardStudents(cycleId, label));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't load the cards");
      } finally {
        setNumbering(false);
      }
    },
    [cycleId],
  );

  useEffect(() => {
    if (authLoading || !user) return;
    Promise.all([listCycles(), getCardSettings(cycleId)])
      .then(([cycles, saved]) => {
        setCycleName(cycles.find((c) => c.id === cycleId)?.name ?? "Selection cycle");
        setSettings(saved.content ?? {});
        const label = saved.content?.label?.trim() ?? "";
        setLabelDraft(label || resolveSettings({}).label);
        setHasSaved(!!label);
        // Numbers are only handed out once a label has been chosen and saved.
        if (label) void loadNumbers(label);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the student cards"));
  }, [cycleId, authLoading, user, loadNumbers]);

  // QR codes: plain text with the ID and the school name only.
  const label = resolved.label;
  useEffect(() => {
    if (!students) return;
    let cancelled = false;
    Promise.all(students.map(async (s) => [s.id, await qrDataUrl(qrText(cardId(label, s.seq)), 264)] as const)).then(
      (pairs) => !cancelled && setQrs(Object.fromEntries(pairs)),
    );
    return () => {
      cancelled = true;
    };
  }, [students, label]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  useEffect(() => {
    const prev = document.title;
    document.title = `PNC Student cards - ${label}`;
    return () => {
      document.title = prev;
    };
  }, [label]);

  const cards: CardData[] = useMemo(
    () =>
      (students ?? []).map((s) => ({
        id: s.id,
        cardId: cardId(label, s.seq),
        name: `${s.first_name} ${s.last_name}`.trim(),
        photoUrl: s.photo_path ? studentDocumentUrl(s.photo_path) : null,
        qr: qrs[s.id] ?? null,
      })),
    [students, label, qrs],
  );
  // Search by name or card ID; spaces and case don't matter.
  const q = search.trim().toLowerCase().replace(/\s+/g, " ");
  const shownCards = q ? cards.filter((c) => c.name.toLowerCase().includes(q) || c.cardId.toLowerCase().includes(q)) : cards;
  const sampleCard: CardData = cards.find((c) => c.photoUrl) ??
    cards[0] ?? { id: "sample", cardId: cardId(label, 1), name: "Sophea Chan", photoUrl: null, qr: null };
  const perSheet = cardsPerSheet(size);
  const missingPhotos = (students ?? []).filter((s) => !s.photo_path);
  const signatureUrl = resolved.signatureImage ? reportPhotoUrl(resolved.signatureImage) : null;
  const printed = only ? cards.filter((c) => c.id === only) : cards;

  function patch(p: Partial<StudentCardSettings>) {
    setSettings((s) => ({ ...s, ...p }));
    setDirty(true);
  }

  async function save(next = settings) {
    setSaving(true);
    try {
      await saveCardSettings(cycleId, next);
      setDirty(false);
      toast.success("Card settings saved");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the card settings");
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Saves the label, then numbers the cards under it (numbers given before are kept). */
  async function applyLabel() {
    const l = labelDraft.trim();
    if (!LABEL_PATTERN.test(l)) {
      toast.error("Use 1–40 letters, numbers, spaces, - or _ in the label");
      return;
    }
    const next = { ...settings, label: l };
    setSettings(next);
    if (await save(next)) {
      setHasSaved(true);
      await loadNumbers(l);
    }
  }

  // Print once every picture on the sheets has loaded.
  async function print(studentId: string | null, pdf = false) {
    if (dirty && !(await save())) return;
    const one = studentId ? cards.find((c) => c.id === studentId) : null;
    // One card: the PDF is named after the student; all cards: after the label.
    printTitle.current = (one ? one.name : `Student cards ${label}`).replace(/[\\/:*?"<>|]+/g, "").trim() || "Student cards";
    setOnly(studentId);
    setPrinting(true);
    if (pdf) toast.info('In the print window choose "Save as PDF" as the printer.');
  }

  useEffect(() => {
    if (!printing) return;
    let cancelled = false;
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".sc-print img")];
    const loaded = (img: HTMLImageElement) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
    Promise.all(imgs.map(loaded))
      .then(() => document.fonts.ready)
      .then(() => new Promise((r) => setTimeout(r, 250)))
      .then(() => {
        if (cancelled) return;
        // The browser names the PDF after the page title.
        const prevTitle = document.title;
        document.title = printTitle.current;
        window.print();
        document.title = prevTitle;
        setPrinting(false);
        setOnly(null);
      });
    return () => {
      cancelled = true;
    };
  }, [printing]);

  async function onPhotoChosen(file: File | undefined) {
    const studentId = photoTarget.current;
    if (!file || !studentId) return;
    setUploadingFor(studentId);
    try {
      const path = await uploadStudentPhoto(await compressImageFile(file), studentId);
      setStudents((list) => list?.map((s) => (s.id === studentId ? { ...s, photo_path: path } : s)) ?? list);
      toast.success("Photo uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't upload the photo");
    } finally {
      setUploadingFor(null);
      if (photoInput.current) photoInput.current.value = "";
    }
  }

  async function onSignatureChosen(file: File | undefined) {
    if (!file) return;
    setSigBusy(true);
    try {
      patch({ signatureImage: await uploadReportPhoto(file) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't upload the image");
    } finally {
      setSigBusy(false);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="text-sm text-destructive">{error}</p>
        <Link href="/finalist" className="mt-4 inline-block text-sm underline">
          Back to Finalists
        </Link>
      </div>
    );
  }

  const busy = printing || saving;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white" style={cardSizeVars(size)}>
      <style>{CARD_CSS + sheetCss(size)}</style>
      <input
        ref={photoInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void onPhotoChosen(e.target.files?.[0])}
      />

      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link href="/finalist" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Finalists
          </Link>
          <span className="text-sm font-semibold">Student cards · Main List{cycleName ? ` · ${cycleName}` : ""}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
          <Button variant="outline" size="sm" disabled={!dirty || busy} onClick={() => void save()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save
          </Button>
          <Button variant="outline" size="sm" disabled={!cards.length || busy} onClick={() => void print(null, true)}>
            <Download className="size-4" />
            Download PDF
          </Button>
          <Button size="sm" disabled={!cards.length || busy} onClick={() => void print(null)}>
            {printing ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
            Print all ({cards.length})
          </Button>
        </div>
      </div>

      <div className="no-print flex flex-col gap-6 p-4 lg:flex-row lg:items-start">
        {/* Settings */}
        <aside className="w-full space-y-5 rounded-lg border bg-white p-4 lg:sticky lg:top-20 lg:w-[380px] lg:shrink-0">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Generation label</h2>
            <p className="text-xs text-muted-foreground">
              Shown on the front and used for the ID (label_001, label_002 …). Numbers follow first-name order and never change once
              given; students added later get the next number.
            </p>
            <div className="flex gap-2">
              <Input value={labelDraft} maxLength={40} onChange={(e) => setLabelDraft(e.target.value)} placeholder="PNC2027" />
              <Button
                size="sm"
                variant={hasSaved && labelDraft.trim() === label ? "outline" : "default"}
                disabled={numbering || saving || (hasSaved && labelDraft.trim() === label)}
                onClick={() => void applyLabel()}
              >
                {numbering && <Loader2 className="size-4 animate-spin" />}
                {hasSaved ? "Apply" : "Create cards"}
              </Button>
            </div>
            {hasSaved && labelDraft.trim() !== label && (
              <p className="text-xs text-amber-700">
                A new label gives new numbers under that label. Cards already printed with {label} keep their IDs.
              </p>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Back of the card</h2>
            <div className="space-y-1.5">
              <Label htmlFor="sc-text">Text</Label>
              <Textarea
                id="sc-text"
                rows={5}
                maxLength={420}
                value={resolved.backText}
                onChange={(e) => patch({ backText: e.target.value })}
              />
              {resolved.backText !== DEFAULT_BACK_TEXT && (
                <button type="button" className="text-xs text-muted-foreground underline" onClick={() => patch({ backText: DEFAULT_BACK_TEXT })}>
                  Use the standard text
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sc-issued">Issued</Label>
                <Input id="sc-issued" type="date" value={resolved.issued} onChange={(e) => patch({ issued: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-expires">Expires</Label>
                <Input id="sc-expires" type="date" value={resolved.expires} onChange={(e) => patch({ expires: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-title">Signer title</Label>
                <Input id="sc-title" maxLength={40} value={resolved.signerTitle} onChange={(e) => patch({ signerTitle: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-name">Signer name</Label>
                <Input id="sc-name" maxLength={40} value={resolved.signerName} onChange={(e) => patch({ signerName: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Signature &amp; stamp image</Label>
              <p className="text-xs text-muted-foreground">Optional. A PNG with a transparent background works best. Without it the box stays empty to sign and stamp by hand.</p>
              <div className="flex items-center gap-2">
                <input
                  ref={sigInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void onSignatureChosen(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Button size="sm" variant="outline" disabled={sigBusy} onClick={() => sigInput.current?.click()}>
                  {sigBusy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                  {resolved.signatureImage ? "Replace" : "Upload"}
                </Button>
                {resolved.signatureImage && (
                  <Button size="sm" variant="ghost" onClick={() => patch({ signatureImage: "" })}>
                    <Trash2 className="size-4" /> Remove
                  </Button>
                )}
              </div>
            </div>
          </section>

          {students && missingPhotos.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Without a photo ({missingPhotos.length})</h2>
              <p className="text-xs text-muted-foreground">These cards show initials until a photo is uploaded.</p>
              <ul className="max-h-60 divide-y overflow-auto rounded-md border">
                {missingPhotos.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                    <span className="min-w-0 truncate">
                      {s.first_name} {s.last_name}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={uploadingFor !== null}
                      onClick={() => {
                        photoTarget.current = s.id;
                        photoInput.current?.click();
                      }}
                    >
                      {uploadingFor === s.id ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                      Upload
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        {/* Cards */}
        <main className="min-w-0 flex-1 space-y-4">
          <section className="rounded-lg border bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-sm font-semibold">Card size</h2>
              {CARD_SIZES.map((z) => (
                <Button
                  key={z.id}
                  size="sm"
                  variant={resolved.size === z.id ? "default" : "outline"}
                  onClick={() => patch({ size: z.id })}
                  title={`${z.w} × ${z.h} mm · ${z.cols * z.rows} per A4 sheet`}
                >
                  {z.name}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">
                {size.w} × {size.h} mm
                {resolved.customUnit !== "mm" && size.id === "custom"
                  ? ` (${fromMm(size.w, resolved.customUnit)} × ${fromMm(size.h, resolved.customUnit)} ${sizeUnit(resolved.customUnit).label})`
                  : ""}{" "}
                · {perSheet} per A4 sheet
              </span>
              {size.id === "custom" && (
                <CustomSizeInputs
                  w={settings.customW ?? size.w}
                  h={settings.customH ?? size.h}
                  unit={resolved.customUnit}
                  onChange={(p) => patch(p)}
                />
              )}
            </div>
            <h2 className="text-sm font-semibold">Card design</h2>
            <p className="mb-3 text-xs text-muted-foreground">Pick a design; the back of the card follows it. Save to keep it for this cycle.</p>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {CARD_TEMPLATES.map((t) => {
                const active = resolved.template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.hint}
                    aria-pressed={active}
                    onClick={() => patch({ template: t.id })}
                    className={`flex shrink-0 flex-col items-center gap-2 rounded-lg border-2 p-2 transition-colors ${
                      active ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted"
                    }`}
                  >
                    <div style={{ zoom: 0.55 }}>
                      <CardFront card={sampleCard} label={label} template={t.id} rounded />
                    </div>
                    <span className={`text-xs ${active ? "font-semibold text-primary" : "text-muted-foreground"}`}>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
          {!hasSaved ? (
            <div className="rounded-lg border bg-white p-8 text-center text-sm text-muted-foreground">
              Check the generation label on the left, then click <strong>Create cards</strong> to give every Main List student their card number.
            </div>
          ) : !students ? (
            <p className="text-sm text-muted-foreground">Loading cards…</p>
          ) : cards.length === 0 ? (
            <div className="rounded-lg border bg-white p-8 text-center text-sm text-muted-foreground">No students on the Main List of this cycle.</div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student name or ID…"
                    className="bg-white pl-8 pr-8"
                    aria-label="Search student cards"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
                {q && (
                  <span className="text-xs text-muted-foreground">
                    {shownCards.length} of {cards.length} match
                  </span>
                )}
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                {cards.length} card{cards.length === 1 ? "" : "s"} · {perSheet} per A4 sheet ·{" "}
                {Math.ceil(cards.length / perSheet)} sheet{cards.length > perSheet ? "s" : ""} (front + back). Print double-sided,{" "}
                {duplexHint(size)}, at 100% scale (not &quot;Fit to page&quot;).
              </p>
              <div className={`grid gap-4 ${size.w < 60 ? "grid-cols-[repeat(auto-fill,minmax(440px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(620px,1fr))]"}`}>
                {shownCards.length === 0 && (
                  <p className="text-sm text-muted-foreground">No student matches &quot;{search.trim()}&quot;.</p>
                )}
                {shownCards.map((c) => (
                  <div key={c.id} className="flex flex-col items-center gap-2 rounded-lg border bg-white p-3">
                    <div className="flex gap-2">
                      <CardFront card={c} label={label} template={resolved.template} rounded />
                      <CardBack card={c} settings={resolved} signatureUrl={signatureUrl} rounded />
                    </div>
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-xs text-muted-foreground">
                        <span className="font-mono">{c.cardId}</span>
                        {!c.photoUrl && " · no photo"}
                      </span>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void print(c.id)}>
                        <Printer className="size-4" /> Print
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {/* What gets printed: hidden on screen. */}
      <div className="sc-print hidden print:block">
        {printing && <CardSheets cards={printed} label={label} settings={resolved} signatureUrl={signatureUrl} />}
      </div>
    </div>
  );
}

/**
 * Width × height for the custom card size, in mm, cm, inch or px. What staff
 * type is kept as typed; the settings always store millimetres.
 */
function CustomSizeInputs({
  w,
  h,
  unit,
  onChange,
}: {
  w: number;
  h: number;
  unit: SizeUnit;
  onChange: (p: Partial<StudentCardSettings>) => void;
}) {
  const [draft, setDraft] = useState({ unit, w: fromMm(w, unit), h: fromMm(h, unit) });
  // Show the stored size again when the unit changes (or the settings load).
  const shown = draft.unit === unit ? draft : { unit, w: fromMm(w, unit), h: fromMm(h, unit) };
  const u = sizeUnit(unit);
  const min = Number(fromMm(CUSTOM_LIMITS.min, unit));

  function edit(side: "w" | "h", text: string) {
    setDraft({ ...shown, [side]: text });
    const n = Number(text);
    if (text.trim() !== "" && Number.isFinite(n)) onChange(side === "w" ? { customW: toMm(n, unit) } : { customH: toMm(n, unit) });
  }

  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs">
      <Input
        type="number"
        aria-label={`Card width in ${u.label}`}
        className="h-8 w-24"
        min={min}
        max={Number(fromMm(CUSTOM_LIMITS.maxW, unit))}
        step={u.step}
        value={shown.w}
        onChange={(e) => edit("w", e.target.value)}
      />
      ×
      <Input
        type="number"
        aria-label={`Card height in ${u.label}`}
        className="h-8 w-24"
        min={min}
        max={Number(fromMm(CUSTOM_LIMITS.maxH, unit))}
        step={u.step}
        value={shown.h}
        onChange={(e) => edit("h", e.target.value)}
      />
      <select
        aria-label="Unit"
        className="h-8 rounded-md border bg-white px-2 text-xs"
        value={unit}
        onChange={(e) => {
          const next = e.target.value as SizeUnit;
          setDraft({ unit: next, w: fromMm(w, next), h: fromMm(h, next) });
          onChange({ customUnit: next });
        }}
      >
        {SIZE_UNITS.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label}
          </option>
        ))}
      </select>
      <span className="text-muted-foreground">width × height{unit === "px" ? " (96 px = 1 inch)" : ""}</span>
    </span>
  );
}
