"use client";
/* eslint-disable @next/next/no-img-element */

/**
 * Editor building blocks shared by the report editors (Written Exams → Report
 * and the Information Sessions Report): collapsible groups, labelled fields,
 * photo upload with captions, extra sections and the scaled A4 preview.
 */
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CUSTOM_PHOTOS, type CustomSection, type ReportPhoto } from "@/features/exam-report/content";
import { compressImageFile } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { reportPhotoUrl, uploadReportPhoto } from "@/services/annualReportService";

/** Shrinks the A4 pages to the preview's width. */
export function ScaledPreview({ children }: { children: React.ReactNode }) {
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

export function Group({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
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

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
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

export function PhotoList({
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

/** Extra chapters staff add themselves (title, text, photos). */
export function CustomSectionsEditor({ list, onChange, hint }: { list: CustomSection[]; onChange: (next: CustomSection[]) => void; hint: string }) {
  const change = (id: string, patch: Partial<CustomSection>) => onChange(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{hint}</p>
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
                if (window.confirm(`Delete "${s.title || `Section ${i + 1}`}"?`)) onChange(list.filter((x) => x.id !== s.id));
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <Textarea value={s.text} placeholder="Text (leave a blank line between paragraphs)" rows={4} maxLength={8000} onChange={(e) => change(s.id, { text: e.target.value })} />
          <PhotoList label="Photos" max={MAX_CUSTOM_PHOTOS} photos={s.photos ?? []} onChange={(next) => change(s.id, { photos: next })} />
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...list, { id: crypto.randomUUID(), title: "", text: "", photos: [] }])}>
        <Plus /> Add a section
      </Button>
    </div>
  );
}
