"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, FileText, ImagePlus, Loader2, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ExamReportDocument } from "@/components/exam-report/ExamReportDocument";
import {
  DEFAULT_TOP_COUNT,
  MAX_CUSTOM_PHOTOS,
  PHOTO_SLOTS,
  SECTIONS,
  TEXTS,
  type CustomSection,
  type ExamReportContent,
  type PhotoSlot,
  type ReportPhoto,
  type TextKey,
} from "@/features/exam-report/content";
import { buildExamReportModel } from "@/features/exam-report/model";
import type { ExamData } from "@/features/written-exam/scoring";
import { compressImageFile } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { reportPhotoUrl, uploadReportPhoto } from "@/services/annualReportService";
import { getExamReport, saveExamReport } from "@/services/examReportService";

type Update = (patch: (c: ExamReportContent) => ExamReportContent) => void;

/**
 * Written Exams → Report: a printable exam report with the PN logo. The
 * figures are calculated from this cycle's exam data; staff add the title,
 * their own text, photos and extra sections, then print / save as PDF.
 */
export function ReportTab({ data }: { data: ExamData }) {
  const cycleId = data.cycle.id;
  const [content, setContent] = useState<ExamReportContent>({});
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wordBusy, setWordBusy] = useState(false);
  const [savedInfo, setSavedInfo] = useState<{ at: string | null; by: string | null }>({ at: null, by: null });

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    getExamReport(cycleId)
      .then((r) => {
        if (cancelled) return;
        setContent(r.content ?? {});
        setSavedInfo({ at: r.updatedAt, by: r.updatedBy });
        setDirty(false);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't load the report"))
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [cycleId]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const model = useMemo(() => buildExamReportModel(data, content), [data, content]);

  const update: Update = (patch) => {
    setContent((c) => patch(c));
    setDirty(true);
  };

  async function save(quiet = false) {
    setSaving(true);
    try {
      const r = await saveExamReport(cycleId, content);
      setDirty(false);
      setSavedInfo({ at: r.updatedAt, by: "you" });
      if (!quiet) toast.success("Report saved");
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the report");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function openPrint() {
    // Open the tab first (pop-up blockers allow it only straight after the click), then save.
    const win = window.open("about:blank", "_blank");
    if (dirty && !(await save(true))) {
      win?.close();
      return;
    }
    const url = `/report/exams/${cycleId}?print=1`;
    if (win) win.location.href = url;
    else window.location.href = url;
  }

  async function downloadWord() {
    setWordBusy(true);
    try {
      const { downloadExamReportDocx } = await import("@/features/exam-report/docx");
      await downloadExamReportDocx(model);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the Word file");
    } finally {
      setWordBusy(false);
    }
  }

  if (!loaded) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const hidden = new Set(content.hidden ?? []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h2 className="font-semibold">Exam report</h2>
          <p className="text-sm text-muted-foreground">
            Figures are calculated from this cycle&apos;s results. Add your own text and photos, then print or save as PDF.
            {savedInfo.at && (
              <span className="block text-xs">
                Last saved {new Date(savedInfo.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                {savedInfo.by ? ` by ${savedInfo.by}` : ""}
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
          <Button variant="outline" onClick={() => save()} disabled={saving || !dirty}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
          <Button variant="outline" onClick={downloadWord} disabled={wordBusy}>
            {wordBusy ? <Loader2 className="animate-spin" /> : <FileText />} Download Word
          </Button>
          <Button onClick={openPrint} disabled={saving}>
            <Printer /> Print / PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(340px,420px)_1fr]">
        {/* ---- Editor ---- */}
        <div className="space-y-3 xl:max-h-[calc(100vh-14rem)] xl:overflow-y-auto xl:pr-1">
          <Group title="Cover" defaultOpen>
            <Field label="Title">
              <Input value={content.title ?? ""} placeholder="Entrance Examination Report" onChange={(e) => update((c) => ({ ...c, title: e.target.value }))} maxLength={120} />
            </Field>
            <Field label="Subtitle">
              <Input
                value={content.subtitle ?? ""}
                placeholder={`Written exam results · ${data.cycle.name}`}
                onChange={(e) => update((c) => ({ ...c, subtitle: e.target.value }))}
                maxLength={160}
              />
            </Field>
            <Field label="Prepared by">
              <Input
                value={content.preparedBy ?? ""}
                placeholder="Selection Team, Passerelles numériques Cambodia"
                onChange={(e) => update((c) => ({ ...c, preparedBy: e.target.value }))}
                maxLength={160}
              />
            </Field>
            <PhotoField slot="cover" content={content} update={update} />
          </Group>

          <Group title="Introduction">
            <TextField k="intro" content={content} update={update} />
            <TextField k="method" content={content} update={update} />
            <PhotoField slot="intro" content={content} update={update} />
          </Group>

          <Group title="Comments on the figures">
            <TextField k="glance_comment" content={content} update={update} />
            <TextField k="rules_comment" content={content} update={update} />
            <TextField k="subjects_comment" content={content} update={update} />
            <TextField k="centers_comment" content={content} update={update} />
            <TextField k="provinces_comment" content={content} update={update} />
          </Group>

          <Group title="Your own sections">
            <CustomSections content={content} update={update} />
          </Group>

          <Group title="Recommendations and conclusion">
            <TextField k="recommendations" content={content} update={update} />
            <TextField k="conclusion" content={content} update={update} />
            <PhotoField slot="conclusion" content={content} update={update} />
          </Group>

          <Group title="Sections to include">
            <div className="space-y-2">
              {SECTIONS.map((s) => (
                <label key={s.key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={!hidden.has(s.key)}
                    onCheckedChange={(v) =>
                      update((c) => {
                        const next = new Set(c.hidden ?? []);
                        if (v) next.delete(s.key);
                        else next.add(s.key);
                        return { ...c, hidden: [...next] };
                      })
                    }
                  />
                  {s.label}
                </label>
              ))}
            </div>
            {!hidden.has("top") && (
              <Field label="How many top scorers to list">
                <Input
                  type="number"
                  min={1}
                  max={50}
                  className="w-24"
                  value={content.topCount ?? DEFAULT_TOP_COUNT}
                  onChange={(e) => update((c) => ({ ...c, topCount: Math.max(1, Math.min(50, Number(e.target.value) || DEFAULT_TOP_COUNT)) }))}
                />
              </Field>
            )}
          </Group>
        </div>

        {/* ---- Preview ---- */}
        <div className="min-w-0 rounded-xl border bg-slate-100 p-3 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span>Preview (A4)</span>
            <span>Updates as you type</span>
          </div>
          <div className="max-h-[calc(100vh-16rem)] overflow-auto">
            <ScaledPreview>
              <ExamReportDocument m={model} />
            </ScaledPreview>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Shrinks the A4 pages to the preview's width. */
function ScaledPreview({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const PAGE_PX = 794; // 210mm at 96dpi
    const measure = () => {
      const s = Math.min(1, (o.clientWidth - 8) / PAGE_PX);
      setScale(s);
      setHeight(i.scrollHeight * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} style={{ height }}>
      <div ref={inner} style={{ width: 794, transform: `scale(${scale})`, transformOrigin: "top left", marginLeft: 4 }}>
        {children}
      </div>
    </div>
  );
}

function Group({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border bg-card">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold">
        {title}
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="space-y-4 border-t px-4 py-4">{children}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function TextField({ k, content, update }: { k: TextKey; content: ExamReportContent; update: Update }) {
  const meta = TEXTS[k];
  return (
    <Field label={meta.label}>
      <Textarea
        value={content.texts?.[k] ?? ""}
        placeholder={meta.hint}
        rows={k === "intro" || k === "recommendations" ? 5 : 3}
        maxLength={8000}
        onChange={(e) => update((c) => ({ ...c, texts: { ...c.texts, [k]: e.target.value } }))}
      />
    </Field>
  );
}

/** Uploads photos (resized when large); returns what was added. */
function usePhotoUpload() {
  const [busy, setBusy] = useState(false);
  async function upload(files: FileList | null, room: number): Promise<ReportPhoto[]> {
    if (!files?.length || room <= 0) return [];
    setBusy(true);
    const added: ReportPhoto[] = [];
    try {
      for (const file of [...files].slice(0, room)) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          toast.error(`${file.name}: use a JPG, PNG or WebP photo`);
          continue;
        }
        const small = await compressImageFile(file, 4.5 * 1024 * 1024, 2400);
        added.push({ path: await uploadReportPhoto(small) });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't upload the photo");
    } finally {
      setBusy(false);
    }
    return added;
  }
  return { busy, upload };
}

function PhotoList({
  photos,
  max,
  onChange,
  label,
}: {
  photos: ReportPhoto[];
  max: number;
  onChange: (next: ReportPhoto[]) => void;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, upload } = usePhotoUpload();
  return (
    <Field label={`${label} (up to ${max})`}>
      <div className="space-y-2">
        {photos.map((p, i) => (
          <div key={p.path} className="flex items-start gap-2">
            <img src={reportPhotoUrl(p.path, 256)} alt="" className="h-16 w-24 shrink-0 rounded-md border object-cover" />
            <Input
              value={p.caption ?? ""}
              placeholder="Caption (optional)"
              maxLength={200}
              onChange={(e) => onChange(photos.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))}
            />
            <Button variant="ghost" size="icon-sm" aria-label="Remove photo" onClick={() => onChange(photos.filter((_, j) => j !== i))}>
              <X className="size-4" />
            </Button>
          </div>
        ))}
        {photos.length < max && (
          <>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple={max - photos.length > 1}
              className="hidden"
              onChange={async (e) => {
                const added = await upload(e.target.files, max - photos.length);
                e.target.value = "";
                if (added.length) onChange([...photos, ...added].slice(0, max));
              }}
            />
            <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              {busy ? "Uploading…" : "Add photo"}
            </Button>
          </>
        )}
      </div>
    </Field>
  );
}

function PhotoField({ slot, content, update }: { slot: PhotoSlot; content: ExamReportContent; update: Update }) {
  const meta = PHOTO_SLOTS[slot];
  return (
    <PhotoList
      label={meta.label}
      max={meta.max}
      photos={content.photos?.[slot] ?? []}
      onChange={(next) => update((c) => ({ ...c, photos: { ...c.photos, [slot]: next } }))}
    />
  );
}

function CustomSections({ content, update }: { content: ExamReportContent; update: Update }) {
  const list = content.custom ?? [];
  const change = (id: string, patch: Partial<CustomSection>) =>
    update((c) => ({ ...c, custom: (c.custom ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Add any extra chapter — e.g. accommodations, exam incidents, a case story. They print before the recommendations.</p>
      {list.map((s, i) => (
        <div key={s.id} className="space-y-3 rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <Input value={s.title} placeholder={`Section ${i + 1} title`} maxLength={120} onChange={(e) => change(s.id, { title: e.target.value })} />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Delete section"
              className="text-red-600"
              onClick={() => {
                if (window.confirm(`Delete "${s.title || `Section ${i + 1}`}"?`)) update((c) => ({ ...c, custom: (c.custom ?? []).filter((x) => x.id !== s.id) }));
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <Textarea value={s.text} placeholder="Text (leave a blank line between paragraphs)" rows={4} maxLength={8000} onChange={(e) => change(s.id, { text: e.target.value })} />
          <PhotoList label="Photos" max={MAX_CUSTOM_PHOTOS} photos={s.photos ?? []} onChange={(next) => change(s.id, { photos: next })} />
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => update((c) => ({ ...c, custom: [...(c.custom ?? []), { id: crypto.randomUUID(), title: "", text: "", photos: [] }] }))}
      >
        <Plus /> Add a section
      </Button>
    </div>
  );
}
