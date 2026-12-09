"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CloudOff, Loader2 } from "lucide-react";
import { ApplicationForm, checkApplication, focusField, KM, REASONS, type FormFile } from "@/components/applications/ApplicationForm";
import { Skeleton } from "@/components/ui/skeleton";
import { useOfflineStatus } from "@/hooks/useOfflineStatus";
import { cleanAnswers, MAX_ATTACHMENTS, MAX_FILE_BYTES, type Answers } from "@/features/scholarship-application/form";
import { patchDownloadedStudent } from "@/lib/offline/bundle";
import { setFlash } from "@/lib/offline/store";
import { compressImageFile } from "@/lib/storage";
import {
  getStudentApplication,
  pendingApplicationUploads,
  removeApplicationFile,
  saveApplicationAnswers,
  uploadApplicationFile,
  type StudentApplication,
} from "@/services/applicationService";
import { getStudent, type StudentDetail } from "@/services/studentService";

/**
 * Staff fill the scholarship application with the student (Field Mode). Works
 * offline: answers, photo and documents stay on the device and are sent with
 * the next sync (lib/offline/queue.ts). Unsent answers are also kept as a
 * draft, so closing the page mid-way loses nothing.
 */

type EntryFile = FormFile & { kind: "photo" | "file"; blob?: Blob; failed?: string | null };

const draftKey = (studentId: string) => `field-apply-draft:${studentId}`;

function startAnswers(student: StudentDetail, app: StudentApplication | null): Answers {
  if (app?.data && Object.keys(app.data).length > 0) return app.data;
  return {
    name_latin: `${student.first_name} ${student.last_name}`.trim(),
    dob: student.dob?.slice(0, 10) ?? "",
    gender: student.gender === "male" || student.gender === "female" ? student.gender : student.gender ? "other" : "",
    phone: student.phone ?? "",
  };
}

export function ApplicationEntry({ studentId, doneHref }: { studentId: string; doneHref: string }) {
  const router = useRouter();
  const { online } = useOfflineStatus();
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [app, setApp] = useState<StudentApplication | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [files, setFiles] = useState<EntryFile[]>([]);
  const [uploading, setUploading] = useState<"photo" | "file" | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getStudent(studentId), getStudentApplication(studentId).catch(() => null), pendingApplicationUploads(studentId)])
      .then(([s, a, pendingUploads]) => {
        if (cancelled) return;
        setStudent(s);
        setApp(a);
        let start = startAnswers(s, a);
        try {
          const draft = localStorage.getItem(draftKey(studentId));
          if (draft) start = { ...start, ...JSON.parse(draft) };
        } catch {}
        setAnswers(start);
        const pendingPhoto = pendingUploads.some((u) => u.kind === "photo");
        const saved: EntryFile[] = (a?.files ?? [])
          // Local stand-ins in the cached copy are replaced by the outbox list below.
          .filter((f) => !f.id.startsWith("local-") && !(pendingPhoto && f.doc_type === "photo"))
          .map((f) => ({ id: f.id, kind: f.doc_type === "photo" ? "photo" : "file", name: f.original_name }));
        const waiting: EntryFile[] = pendingUploads.map((u) => ({ id: u.id, kind: u.kind, name: u.name, blob: u.blob, pending: true, failed: u.failed }));
        setFiles([...saved, ...waiting]);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to load student"));
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const photo = files.find((f) => f.kind === "photo") ?? null;
  const attachments = files.filter((f) => f.kind === "file");

  // Preview of a photo taken on this device (a saved one isn't downloaded for offline use).
  useEffect(() => {
    if (!photo?.blob) return setPhotoSrc(null);
    const src = URL.createObjectURL(photo.blob);
    setPhotoSrc(src);
    return () => URL.revokeObjectURL(src);
  }, [photo?.blob]);

  const set = (key: string, v: Answers[string]) => {
    setAnswers((a) => {
      const next = { ...a, [key]: v };
      try {
        localStorage.setItem(draftKey(studentId), JSON.stringify(next));
      } catch {}
      return next;
    });
    setError(null);
  };

  async function pick(kind: "photo" | "file", picked: FileList | null) {
    if (!picked || picked.length === 0) return;
    setError(null);
    const list = Array.from(picked).slice(0, kind === "photo" ? 1 : MAX_ATTACHMENTS - attachments.length);
    if (kind === "file" && list.length === 0) return setError(REASONS.too_many_files);
    setUploading(kind);
    try {
      for (const original of list) {
        const file = original.type.startsWith("image/") ? await compressImageFile(original, MAX_FILE_BYTES) : original;
        if (file.size > MAX_FILE_BYTES) {
          setError(REASONS.file_too_large);
          continue;
        }
        const allowed = kind === "photo" ? ["image/jpeg", "image/png", "image/webp"] : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
        if (!allowed.includes(file.type)) {
          setError(REASONS.bad_file);
          continue;
        }
        const r = await uploadApplicationFile(studentId, kind, file);
        const added: EntryFile = { id: r.id, kind, name: r.name, pending: r.queued, blob: file };
        setFiles((fs) => (kind === "photo" ? [...fs.filter((f) => f.kind !== "photo"), added] : [...fs, added]));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setUploading(null);
    }
  }

  async function remove(id: string) {
    try {
      await removeApplicationFile(studentId, id);
      setFiles((fs) => fs.filter((f) => f.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't remove the file.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTried(true);
    const problem = checkApplication(answers, !!photo, attachments.length);
    if (problem) {
      if (problem.focusKey) focusField(problem.focusKey);
      return setError(problem.error);
    }
    setSending(true);
    try {
      const data = cleanAnswers(answers);
      const r = await saveApplicationAnswers(studentId, data);
      const queued = "queued" in r;
      const submittedAt = new Date().toISOString();
      // Field Mode's list moves the student off the Application tab.
      await patchDownloadedStudent(studentId, {
        application: queued ? { ...(app ?? { token: "" }), data, submitted_at: submittedAt } : r,
      }).catch(() => {});
      try {
        localStorage.removeItem(draftKey(studentId));
      } catch {}
      const message = queued ? "Application saved on this device — it will sync automatically when you're back online" : "Application submitted";
      if (queued) setFlash(message);
      toast.success(message);
      router.push(doneHref);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (!student) return <Skeleton className="h-96 w-full max-w-2xl" />;

  const name = typeof answers.name_latin === "string" && answers.name_latin.trim() ? answers.name_latin.trim() : `${student.first_name} ${student.last_name}`;
  const failedUploads = files.filter((f) => f.failed);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <Link href={doneHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Field Mode
      </Link>
      <ApplicationForm
        studentName={name}
        studentCode={student.student_code}
        banner={
          <div className="mt-4 space-y-2">
            <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              Filling in for the student. Go through each question with them.
              {!online && (
                <span className="mt-1 flex items-center gap-1.5 font-medium">
                  <CloudOff className="size-3.5" /> Offline — everything is saved on this device and sent when you&apos;re back online.
                </span>
              )}
            </p>
            {app?.submitted_at && (
              <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                <span style={KM}>បានបញ្ជូនរួចហើយ។</span> Already submitted on {new Date(app.submitted_at).toLocaleString()}. Submitting again replaces the answers.
              </p>
            )}
            {failedUploads.length > 0 && (
              <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                {failedUploads.length} file{failedUploads.length === 1 ? "" : "s"} couldn&apos;t be uploaded ({failedUploads[0].failed}). Remove and attach again.
              </p>
            )}
          </div>
        }
        answers={answers}
        onChange={set}
        photo={photo}
        photoSrc={photoSrc}
        attachments={attachments}
        uploading={uploading}
        onPick={pick}
        onRemove={remove}
        error={error}
        tried={tried}
        sending={sending}
        onSubmit={submit}
        footer={
          sending ? (
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> Saving…
            </p>
          ) : null
        }
      />
    </div>
  );
}
