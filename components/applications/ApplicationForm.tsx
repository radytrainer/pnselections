"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { Camera, CloudOff, FileText, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  DECLARATION,
  DOCUMENTS_TO_ATTACH,
  invalidUrls,
  isShown,
  MAX_ATTACHMENTS,
  MIN_ATTACHMENTS,
  missingRequired,
  SECTIONS,
  type Answers,
  type Field,
} from "@/features/scholarship-application/form";

/**
 * The scholarship application form (migration 0068), Khmer + English, shared
 * by the student's own link page (/apply/[token]) and staff filling it on the
 * student's behalf in Field Mode (/field/application, also offline). The pages
 * own loading, saving and uploads; this renders the form.
 */

export const KM = { fontFamily: "var(--font-battambang)" } as const;

export const REASONS: Record<string, string> = {
  closed: "This form is closed. · ទម្រង់នេះត្រូវបានបិទ។",
  expired: "This link has expired. · តំណនេះផុតកំណត់ហើយ។",
  not_found: "This link doesn't exist. · រកមិនឃើញតំណនេះទេ។",
  bad_data: "Some answers couldn't be saved. Please check the form. · សូមពិនិត្យទម្រង់ម្តងទៀត។",
  bad_file: "Please choose a JPG, PNG or WebP image (or a PDF for documents). · សូមជ្រើសរើសរូបភាព JPG, PNG ឬ PDF។",
  file_too_large: "That file is too big (max 5 MB). · ឯកសារធំពេក (អតិបរមា 5 MB)។",
  too_many_files: `You can attach at most ${MAX_ATTACHMENTS} files. Remove one first. · អាចភ្ជាប់បានត្រឹម ${MAX_ATTACHMENTS} ឯកសារ។`,
  too_many: "Too many tries from this device. Please wait a few minutes. · សូមរង់ចាំបន្តិច។",
  photo_required: "Please upload your photo (4×6). · សូមបញ្ចូលរូបថត ៤×៦។",
  declaration: "Please tick the declaration at the end of the form. · សូមធីកការធានានៅខាងចុង។",
  attachment_required: "Please attach at least one document (map to your home, family book…). · សូមភ្ជាប់ឯកសារយ៉ាងហោចណាស់មួយ។",
  bad_url: "The Google Maps link doesn't look right. Copy it from Google Maps → Share → Copy link. · តំណ Google Map មិនត្រឹមត្រូវ។",
};

export function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-muted/40 px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <div className="flex justify-center">
          <Logo />
        </div>
        {children}
        <p className="text-center text-xs text-muted-foreground">Passerelles Numériques Cambodia · Scholarship selection</p>
      </div>
    </main>
  );
}

export function Notice({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-xl border bg-card p-6 text-center shadow-sm">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-muted">{icon}</div>
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground" style={KM}>
        {text}
      </p>
    </div>
  );
}

export function ageFrom(dob: string): number | null {
  const d = new Date(dob + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** Everything the Submit button checks, in order; null when the form can be sent. */
export function checkApplication(answers: Answers, hasPhoto: boolean, attachmentCount: number): { error: string; focusKey?: string } | null {
  const missing = missingRequired(answers);
  if (missing.length > 0) {
    return {
      error: `${missing.length} question${missing.length === 1 ? " is" : "s are"} not answered yet (marked in red), starting with “${missing[0].en}”. · មានសំណួរ ${missing.length} មិនទាន់បំពេញ។`,
      focusKey: missing[0].key,
    };
  }
  const badUrls = invalidUrls(answers);
  if (badUrls.length > 0) return { error: REASONS.bad_url, focusKey: badUrls[0].key };
  if (!hasPhoto) return { error: REASONS.photo_required };
  if (attachmentCount < MIN_ATTACHMENTS) return { error: REASONS.attachment_required };
  if (answers[DECLARATION.key] !== true) return { error: REASONS.declaration };
  return null;
}

/** Scrolls to and focuses a question (after a failed Submit). */
export function focusField(key: string) {
  const el = document.getElementById(`f-${key}`);
  el?.scrollIntoView({ block: "center" });
  el?.focus({ preventScroll: true });
}

function FieldLabel({ f, htmlFor, as = "label" }: { f: Pick<Field, "km" | "en" | "required">; htmlFor?: string; as?: "label" | "legend" }) {
  const content = (
    <>
      <span style={KM}>{f.km}</span> <span className="text-muted-foreground">· {f.en}</span>
      {f.required && <span className="ml-0.5 text-rose-600">*</span>}
    </>
  );
  return as === "legend" ? (
    <legend className="mb-1.5 text-sm font-medium">{content}</legend>
  ) : (
    <label htmlFor={htmlFor} className="block text-sm font-medium">
      {content}
    </label>
  );
}

function Choice({ type, name, checked, onChange, km, en }: { type: "radio" | "checkbox"; name: string; checked: boolean; onChange: () => void; km: string; en: string }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors",
        checked ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted",
      )}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} className="size-4 shrink-0 accent-primary" />
      <span className="leading-tight">
        <span style={KM}>{km}</span>
        <span className="block text-xs font-normal text-muted-foreground">{en}</span>
      </span>
    </label>
  );
}

function RequiredHint({ show, text = "Required · សូមបំពេញ" }: { show: boolean; text?: string }) {
  return show ? (
    <p className="text-xs text-rose-600" style={KM}>
      {text}
    </p>
  ) : null;
}

function FieldInput({ f, value, set, invalid, invalidText }: { f: Field; value: Answers[string] | undefined; set: (v: Answers[string]) => void; invalid?: boolean; invalidText?: string }) {
  const id = `f-${f.key}`;
  if (f.type === "radio" || f.type === "checks") {
    const list = Array.isArray(value) ? value : [];
    const toggle = (v: string) => {
      if (f.type === "radio") return set(v);
      // "None" excludes the other choices (and the other way round).
      if (v === "none") return set(list.includes("none") ? [] : ["none"]);
      const next = list.includes(v) ? list.filter((x) => x !== v) : [...list.filter((x) => x !== "none"), v];
      set(next);
    };
    return (
      <fieldset className="space-y-1.5" id={id} tabIndex={-1} aria-invalid={invalid || undefined}>
        <FieldLabel f={f} as="legend" />
        <div className={cn("grid gap-2", (f.options?.length ?? 0) > 3 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
          {f.options!.map((o) => (
            <Choice
              key={o.value}
              type={f.type === "radio" ? "radio" : "checkbox"}
              name={f.key}
              checked={f.type === "radio" ? value === o.value : list.includes(o.value)}
              onChange={() => toggle(o.value)}
              km={o.km}
              en={o.en}
            />
          ))}
        </div>
        <RequiredHint show={!!invalid} text={invalidText} />
      </fieldset>
    );
  }
  const str = typeof value === "string" ? value : "";
  // An older free-text answer that isn't one of the options stays visible until changed.
  const legacy = f.type === "select" && str && !f.options?.some((o) => o.value === str);
  return (
    <div className="space-y-1.5">
      <FieldLabel f={f} htmlFor={id} />
      {f.type === "select" ? (
        <select
          id={id}
          value={str}
          onChange={(e) => set(e.target.value)}
          aria-invalid={invalid || undefined}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          style={KM}
        >
          <option value="">— ជ្រើសរើស · Choose —</option>
          {legacy && <option value={str}>{str}</option>}
          {f.options!.map((o) => (
            <option key={o.value} value={o.value}>
              {o.km} · {o.en}
            </option>
          ))}
        </select>
      ) : f.type === "textarea" ? (
        <Textarea id={id} value={str} onChange={(e) => set(e.target.value)} maxLength={f.max} rows={3} placeholder={f.placeholder} aria-invalid={invalid || undefined} />
      ) : (
        <Input
          id={id}
          type={f.type === "tel" ? "tel" : f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
          inputMode={f.type === "number" ? "numeric" : f.type === "tel" ? "tel" : f.type === "url" ? "url" : undefined}
          aria-invalid={invalid || undefined}
          value={str}
          onChange={(e) => set(f.type === "number" ? e.target.value.replace(/[^\d]/g, "") : e.target.value)}
          maxLength={f.type === "date" ? undefined : f.max}
          placeholder={f.placeholder}
          className="h-10"
        />
      )}
      <RequiredHint show={!!invalid} text={invalidText} />
    </div>
  );
}

/** A photo or attachment shown on the form. `pending`: saved on this device, not uploaded yet. */
export type FormFile = { id: string; name: string | null; href?: string | null; pending?: boolean };

export function ApplicationForm({
  studentName,
  studentCode,
  academicYear,
  banner,
  answers,
  onChange,
  photo,
  photoSrc,
  attachments,
  uploading,
  onPick,
  onRemove,
  error,
  tried,
  sending,
  onSubmit,
  footer,
}: {
  studentName: string;
  studentCode: string;
  academicYear?: string | null;
  /** Shown under the header, e.g. "already sent" or "filled by staff". */
  banner?: ReactNode;
  answers: Answers;
  onChange: (key: string, value: Answers[string]) => void;
  photo: FormFile | null;
  /** Image to show for the photo (null: a placeholder saying a photo is attached). */
  photoSrc: string | null;
  attachments: FormFile[];
  uploading: "photo" | "file" | null;
  onPick: (kind: "photo" | "file", files: FileList | null) => Promise<void> | void;
  onRemove: (id: string) => void;
  error: string | null;
  /** After a Submit attempt, empty required fields are marked. */
  tried: boolean;
  sending: boolean;
  onSubmit: (e: React.FormEvent) => void;
  footer?: ReactNode;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const missingKeys = useMemo(() => new Set(missingRequired(answers).map((f) => f.key)), [answers]);
  const badUrlKeys = useMemo(() => new Set(invalidUrls(answers).map((f) => f.key)), [answers]);
  const age = typeof answers.dob === "string" && answers.dob ? ageFrom(answers.dob) : null;

  async function pick(kind: "photo" | "file", files: FileList | null) {
    await onPick(kind, files);
    if (photoInput.current) photoInput.current.value = "";
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex flex-col-reverse items-center gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="text-center sm:text-left">
            <h1 className="text-xl font-semibold" style={KM}>
              ពាក្យស្នើរសុំអាហារូបករណ៍
            </h1>
            <p className="text-sm text-muted-foreground">Scholarship application form</p>
            {academicYear && (
              <p className="mt-1 text-sm">
                <span style={KM}>ឆ្នាំសិក្សា</span> · Academic year {academicYear}
              </p>
            )}
            <p className="mt-2 text-sm font-medium">
              {studentName} <span className="font-mono text-xs text-muted-foreground">{studentCode}</span>
            </p>
          </div>
          {/* Photo 4x6 */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => photoInput.current?.click()}
              disabled={uploading === "photo"}
              className={cn(
                "relative flex h-36 w-24 items-center justify-center overflow-hidden rounded-md border-2 border-dashed bg-muted/40 text-muted-foreground transition-colors hover:border-primary hover:text-primary",
                photo && "border-solid",
              )}
              aria-label={photo ? "Change photo" : "Upload photo"}
            >
              {uploading === "photo" ? (
                <Loader2 className="size-5 animate-spin" />
              ) : photo && photoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoSrc} alt="Student photo" className="size-full object-cover" />
              ) : photo ? (
                <span className="flex flex-col items-center gap-1 px-1 text-center text-xs text-emerald-700">
                  <Camera className="size-5" />
                  Photo attached
                </span>
              ) : (
                <span className="flex flex-col items-center gap-1 px-1 text-center text-xs">
                  <Camera className="size-5" />
                  <span style={KM}>រូបថត</span>4 × 6
                </span>
              )}
            </button>
            <span className="text-xs text-muted-foreground">
              {photo ? "Tap to change" : "Photo"} <span className="text-rose-600">*</span>
            </span>
            {photo?.pending && (
              <span className="flex items-center gap-1 text-[11px] text-sky-700">
                <CloudOff className="size-3" /> Not uploaded yet
              </span>
            )}
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick("photo", e.target.files)} />
          </div>
        </div>
        {banner}
      </div>

      {SECTIONS.map((section) => (
        <section key={section.id} className="rounded-xl border bg-card shadow-sm">
          <div className="border-b px-5 py-3">
            <h2 className="font-semibold" style={KM}>
              {section.km}
            </h2>
            <p className="text-xs text-muted-foreground">{section.en}</p>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            {section.note && (
              <p className="text-sm font-medium sm:col-span-2">
                <span style={KM}>{section.note.km}</span> <span className="text-muted-foreground">· {section.note.en}</span>
              </p>
            )}
            {section.fields
              .filter((f) => isShown(f, answers))
              .map((f) => (
                <div key={f.key} className={cn(!f.half && "sm:col-span-2")}>
                  <FieldInput
                    f={f}
                    value={answers[f.key]}
                    set={(v) => onChange(f.key, v)}
                    invalid={tried && (missingKeys.has(f.key) || badUrlKeys.has(f.key))}
                    invalidText={badUrlKeys.has(f.key) ? "Not a valid link · តំណមិនត្រឹមត្រូវ" : undefined}
                  />
                  {f.key === "dob" && age !== null && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span style={KM}>អាយុ</span> · Age {age}
                    </p>
                  )}
                </div>
              ))}
          </div>
        </section>
      ))}

      {/* Part 6 — documents */}
      <section className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-3">
          <h2 className="font-semibold" style={KM}>
            ផ្នែក ៦៖ ឯកសារត្រូវភ្ជាប់ <span className="text-rose-600">*</span>
          </h2>
          <p className="text-xs text-muted-foreground">Part 6: Documents to attach — at least {MIN_ATTACHMENTS}, up to {MAX_ATTACHMENTS} files (photos or PDF, 5 MB each)</p>
        </div>
        <div className="space-y-3 p-5">
          <ul className="space-y-1 text-sm">
            {DOCUMENTS_TO_ATTACH.map((d) => (
              <li key={d.value} className="flex gap-2">
                <Paperclip className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  <span style={KM}>{d.km}</span> <span className="text-muted-foreground">· {d.en}</span>
                </span>
              </li>
            ))}
          </ul>
          {attachments.length > 0 && (
            <ul className="divide-y rounded-md border">
              {attachments.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  {f.href ? (
                    <a href={f.href} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:underline">
                      {f.name || "File"}
                    </a>
                  ) : (
                    <span className="min-w-0 flex-1 truncate">{f.name || "File"}</span>
                  )}
                  {f.pending && (
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-sky-700">
                      <CloudOff className="size-3" /> Not uploaded yet
                    </span>
                  )}
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${f.name ?? "file"}`} onClick={() => onRemove(f.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={uploading === "file" || attachments.length >= MAX_ATTACHMENTS}
            onClick={() => fileInput.current?.click()}
          >
            {uploading === "file" ? <Loader2 className="animate-spin" /> : <Upload />}
            {attachments.length >= MAX_ATTACHMENTS ? `${MAX_ATTACHMENTS} files attached (maximum)` : `Attach files · ភ្ជាប់ឯកសារ (${attachments.length}/${MAX_ATTACHMENTS})`}
          </Button>
          <RequiredHint show={tried && attachments.length < MIN_ATTACHMENTS} text="Attach at least one document · សូមភ្ជាប់ឯកសារយ៉ាងហោចណាស់មួយ" />
          <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => pick("file", e.target.files)} />
        </div>
      </section>

      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <label className="flex cursor-pointer gap-3 text-sm">
          <input
            type="checkbox"
            checked={answers[DECLARATION.key] === true}
            onChange={(e) => onChange(DECLARATION.key, e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span>
            <span style={KM}>{DECLARATION.km}</span>
            <span className="mt-0.5 block text-muted-foreground">{DECLARATION.en}</span>
          </span>
        </label>
        {error && (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" style={KM}>
            {error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full text-base" disabled={sending || uploading !== null}>
          {sending && <Loader2 className="animate-spin" />}
          <span style={KM}>បញ្ជូន</span> · Submit
        </Button>
        {footer}
      </section>
    </form>
  );
}
