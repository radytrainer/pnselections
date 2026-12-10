"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Download, FileText, Loader2, PanelLeftClose, PanelLeftOpen, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { examReportPrintCss } from "@/components/exam-report/ExamReportDocument";
import { ISReportDocument } from "@/components/is-report/ISReportDocument";
import { ISReportEditor } from "@/components/is-report/ISReportEditor";
import type { ISReportContent } from "@/features/is-report/content";
import { buildISReportModel } from "@/features/is-report/model";
import { getISReport, saveISReport } from "@/services/isReportService";
import { useAuth } from "@/hooks/useAuth";
import { listCycles } from "@/services/lookupService";
import { getIsReportRegistrations, listInformationSessions, type InformationSession, type IsReportRegistration } from "@/services/informationSessionService";

const TITLE = "Information Sessions Report";

/**
 * Information Sessions Report for one cycle. Opened from IS → Report; with
 * ?print=1 the print dialog opens at once ("Save as PDF" gives the PDF).
 * Rendering in the browser keeps Khmer text displaying correctly. Staff can
 * edit the title, add their own text, photos and sections in the side panel
 * (saved per cycle, migration 0076); the figures always come from the data.
 */
export default function ISReportPage() {
  const { cycleId } = useParams<{ cycleId: string }>();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<{ cycleName: string; sessions: InformationSession[]; regs: IsReportRegistration[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wordBusy, setWordBusy] = useState(false);
  const [content, setContent] = useState<ISReportContent>({});
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedInfo, setSavedInfo] = useState<{ at: string | null; by: string | null }>({ at: null, by: null });
  const printMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("print") === "1";

  useEffect(() => {
    if (authLoading || !user) return;
    // The saved text and photos are optional: without access the report still shows the figures.
    const saved = getISReport(cycleId)
      .then((r) => ({ ok: true as const, r }))
      .catch(() => ({ ok: false as const, r: null }));
    Promise.all([listCycles(), listInformationSessions(cycleId), getIsReportRegistrations(cycleId), saved])
      .then(([cycles, sessions, regs, s]) => {
        setContent(s.r?.content ?? {});
        setSavedInfo({ at: s.r?.updatedAt ?? null, by: s.r?.updatedBy ?? null });
        setCanEdit(s.ok);
        setData({ cycleName: cycles.find((c) => c.id === cycleId)?.name ?? "Selection cycle", sessions, regs });
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the report"));
  }, [cycleId, authLoading, user]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const model = useMemo(() => (data ? buildISReportModel(data.cycleName, data.sessions, data.regs, content) : null), [data, content]);

  function update(patch: (c: ISReportContent) => ISReportContent) {
    setContent((c) => patch(c));
    setDirty(true);
  }

  async function save() {
    setSaving(true);
    try {
      const r = await saveISReport(cycleId, content);
      setDirty(false);
      setSavedInfo({ at: r.updatedAt, by: "you" });
      toast.success("Report saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the report");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!model) return;
    const prev = document.title;
    document.title = `PNC ${model.title} - ${model.cycleName}`;
    return () => {
      document.title = prev;
    };
  }, [model]);

  // Print once the logo and photos have loaded.
  const ready = !!model;
  useEffect(() => {
    if (!ready || !printMode) return;
    let cancelled = false;
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".er-doc img")];
    const loaded = (img: HTMLImageElement) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
    Promise.all(imgs.map(loaded))
      .then(() => new Promise((r) => setTimeout(r, 300)))
      .then(() => !cancelled && window.print());
    return () => {
      cancelled = true;
    };
  }, [ready, printMode]);

  async function downloadWord() {
    if (!model) return;
    setWordBusy(true);
    try {
      const { downloadISReportDocx } = await import("@/features/is-report/docx");
      await downloadISReportDocx(model);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the Word file");
    } finally {
      setWordBusy(false);
    }
  }

  const showEditor = canEdit && editing && !printMode;

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <style>{examReportPrintCss(TITLE)}</style>
      <div className={`no-print mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 px-4 ${showEditor ? "max-w-[calc(210mm+460px)]" : "max-w-[210mm] sm:px-0"}`}>
        <Link href="/info-sessions" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to Information sessions
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && !printMode && (
            <>
              {dirty ? (
                <span className="text-xs font-medium text-amber-600">Unsaved changes</span>
              ) : (
                savedInfo.at && (
                  <span className="hidden text-xs text-muted-foreground xl:inline">
                    Saved {new Date(savedInfo.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                    {savedInfo.by ? ` by ${savedInfo.by}` : ""}
                  </span>
                )
              )}
              <Button variant="outline" onClick={() => setEditing((v) => !v)}>
                {editing ? <PanelLeftClose /> : <PanelLeftOpen />} {editing ? "Hide editor" : "Edit report"}
              </Button>
              <Button variant="outline" onClick={save} disabled={saving || !dirty}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />} Save
              </Button>
            </>
          )}
          <Button variant="outline" onClick={downloadWord} disabled={!model || wordBusy}>
            {wordBusy ? <Loader2 className="animate-spin" /> : <FileText />} Download Word
          </Button>
          <Button onClick={() => window.print()} disabled={!model}>
            <Download /> Download PDF
          </Button>
        </div>
      </div>
      {!authLoading && !user ? (
        <p className="py-20 text-center text-sm text-rose-700">Please sign in to view this report.</p>
      ) : error ? (
        <p className="py-20 text-center text-sm text-rose-700">{error}</p>
      ) : !model ? (
        <p className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Preparing report…
        </p>
      ) : showEditor ? (
        <div className="mx-auto flex max-w-[calc(210mm+460px)] flex-col items-start gap-4 px-4 xl:flex-row print:block print:max-w-none print:p-0">
          <aside className="no-print w-full shrink-0 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:w-[420px] xl:overflow-y-auto xl:pr-1">
            <ISReportEditor content={content} cycleName={model.cycleName} update={update} />
          </aside>
          <div className="min-w-0 overflow-x-auto print:overflow-visible">
            <ISReportDocument m={model} />
          </div>
        </div>
      ) : (
        <ISReportDocument m={model} />
      )}
    </div>
  );
}
