"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2, Lock, Pencil, TimerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compressImageFile } from "@/lib/storage";
import { cleanAnswers, MAX_ATTACHMENTS, MAX_FILE_BYTES, type Answers } from "@/features/scholarship-application/form";
import { ApplicationForm, checkApplication, focusField, KM, Notice, REASONS, Shell } from "@/components/applications/ApplicationForm";
import {
  getPublicApplication,
  publicApplicationFileUrl,
  removePublicApplicationFile,
  submitPublicApplication,
  uploadPublicApplicationFile,
  type PublicApplication,
  type PublicApplicationFile,
} from "@/services/applicationService";

/**
 * Public scholarship application form (migration 0068), one link per student,
 * opened from the link or QR code staff give after the interview — no login.
 * Khmer + English labels, following the paper form ពាក្យស្នើរសុំអាហារូបករណ៍.
 */

/** First answers: the saved ones, or what the school already knows about the student. */
function initialAnswers(app: Extract<PublicApplication, { status: "open" }>): Answers {
  if (app.data && Object.keys(app.data).length > 0) return app.data;
  const s = app.student;
  return {
    name_latin: `${s.first_name} ${s.last_name}`.trim(),
    dob: s.dob?.slice(0, 10) ?? "",
    gender: s.gender === "male" || s.gender === "female" ? s.gender : s.gender ? "other" : "",
    phone: s.phone ?? "",
  };
}

const draftKey = (token: string) => `apply-draft:${token}`;

export default function ApplyPage() {
  const { token } = useParams<{ token: string }>();
  const [app, setApp] = useState<PublicApplication | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [files, setFiles] = useState<PublicApplicationFile[]>([]);
  const [uploading, setUploading] = useState<"photo" | "file" | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  /** After a Submit attempt, empty required fields are marked. */
  const [tried, setTried] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);

  useEffect(() => {
    getPublicApplication(token)
      .then((a) => {
        setApp(a);
        if (a.status !== "open") return;
        let start = initialAnswers(a);
        // Unsent changes on this device (e.g. the page was closed mid-way) win over the saved copy.
        try {
          const draft = localStorage.getItem(draftKey(token));
          if (draft) start = { ...start, ...JSON.parse(draft) };
        } catch {}
        setAnswers(start);
        setFiles(a.files);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the form"));
  }, [token]);

  const set = (key: string, v: Answers[string]) => {
    setAnswers((a) => {
      const next = { ...a, [key]: v };
      try {
        localStorage.setItem(draftKey(token), JSON.stringify(next));
      } catch {}
      return next;
    });
    setError(null);
  };

  const photo = files.find((f) => f.kind === "photo") ?? null;
  const attachments = files.filter((f) => f.kind === "file");

  async function upload(kind: "photo" | "file", picked: FileList | null) {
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
        const r = await uploadPublicApplicationFile(token, kind, file);
        if (!r.ok) {
          setError(REASONS[r.reason ?? ""] ?? "Upload failed. Please try again.");
          if (r.reason === "closed" || r.reason === "expired" || r.reason === "not_found") setApp({ status: r.reason });
          break;
        }
        const added: PublicApplicationFile = { id: r.id!, kind, name: original.name, uploaded_at: new Date().toISOString() };
        setFiles((fs) => (kind === "photo" ? [...fs.filter((f) => f.kind !== "photo"), added] : [...fs, added]));
        if (kind === "photo") setPhotoVersion((v) => v + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setUploading(null);
    }
  }

  async function remove(id: string) {
    try {
      const r = await removePublicApplicationFile(token, id);
      if (r.ok) setFiles((fs) => fs.filter((f) => f.id !== id));
      else setError(REASONS[r.reason ?? ""] ?? "Couldn't remove the file.");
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
      const r = await submitPublicApplication(token, cleanAnswers(answers));
      if (r.ok) {
        try {
          localStorage.removeItem(draftKey(token));
        } catch {}
        setDone(true);
        window.scrollTo({ top: 0 });
      } else if (r.reason === "closed" || r.reason === "expired" || r.reason === "not_found") {
        setApp({ status: r.reason });
      } else {
        setError(REASONS[r.reason ?? ""] ?? "Something went wrong. Please try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (loadError) return <Shell><Notice icon={<TimerOff className="size-6 text-muted-foreground" />} title="Couldn't load the form" text={loadError} /></Shell>;
  if (!app)
    return (
      <Shell>
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      </Shell>
    );
  if (app.status === "not_found") return <Shell><Notice icon={<Lock className="size-6 text-muted-foreground" />} title="Link not found" text={REASONS.not_found} /></Shell>;
  if (app.status === "closed") return <Shell><Notice icon={<Lock className="size-6 text-muted-foreground" />} title="Form closed" text={REASONS.closed} /></Shell>;
  if (app.status === "expired") return <Shell><Notice icon={<TimerOff className="size-6 text-muted-foreground" />} title="Link expired" text={REASONS.expired} /></Shell>;

  const name = typeof answers.name_latin === "string" && answers.name_latin.trim() ? answers.name_latin.trim() : `${app.student.first_name} ${app.student.last_name}`;

  if (done) {
    return (
      <Shell>
        <div className="rounded-xl border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/15">
            <CheckCircle2 className="size-7 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h1 className="text-lg font-semibold">Thank you, {name}!</h1>
          <p className="mt-1 text-sm text-muted-foreground" style={KM}>
            អរគុណ! ពាក្យស្នើរសុំរបស់អ្នកត្រូវបានបញ្ជូនដោយជោគជ័យ។
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Your application has been sent. We will contact you about the next steps.</p>
          <Button variant="outline" className="mt-5" onClick={() => setDone(false)}>
            <Pencil /> Change my answers · កែប្រែ
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <ApplicationForm
        studentName={name}
        studentCode={app.student.student_code}
        academicYear={app.academic_year}
        banner={
          app.submitted_at && (
            <p className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <span style={KM}>អ្នកបានបញ្ជូនរួចហើយ។ អ្នកអាចកែប្រែ ហើយបញ្ជូនម្តងទៀតបាន។</span>
              <br />
              Sent on {new Date(app.submitted_at).toLocaleString()}. You can change your answers and send again.
            </p>
          )
        }
        answers={answers}
        onChange={set}
        photo={photo}
        photoSrc={photo ? `${publicApplicationFileUrl(token, photo.id)}?v=${photoVersion}` : null}
        attachments={attachments.map((f) => ({ ...f, href: publicApplicationFileUrl(token, f.id) }))}
        uploading={uploading}
        onPick={upload}
        onRemove={remove}
        error={error}
        tried={tried}
        sending={sending}
        onSubmit={submit}
        footer={
          app.expires_at && (
            <p className="text-center text-xs text-muted-foreground">
              This form closes {new Date(app.expires_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
          )
        }
      />
    </Shell>
  );
}
