"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExamReportDocument, examReportPrintCss } from "@/components/exam-report/ExamReportDocument";
import { buildExamReportModel } from "@/features/exam-report/model";
import type { ExamReportContent } from "@/features/exam-report/content";
import type { ExamData } from "@/features/written-exam/scoring";
import { useAuth } from "@/hooks/useAuth";
import { getExamReport } from "@/services/examReportService";
import { getExamData } from "@/services/writtenExamService";

/**
 * Print view of the Exam Report (saved version). Opened from Written Exams →
 * Report with ?print=1, which brings up the print dialog — "Save as PDF"
 * gives the PDF. Rendering in the browser keeps Khmer text displaying correctly.
 */
export default function ExamReportPrintPage() {
  const { cycleId } = useParams<{ cycleId: string }>();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<{ exam: ExamData; content: ExamReportContent } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    Promise.all([getExamData(cycleId), getExamReport(cycleId)])
      .then(([exam, saved]) => setData({ exam, content: saved.content ?? {} }))
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the report"));
  }, [cycleId, authLoading, user]);

  const model = useMemo(() => (data ? buildExamReportModel(data.exam, data.content) : null), [data]);

  useEffect(() => {
    if (!model) return;
    const prev = document.title;
    document.title = `PNC ${model.title} - ${model.cycleName}`;
    return () => {
      document.title = prev;
    };
  }, [model]);

  // Print once the logo and photos have loaded.
  useEffect(() => {
    if (!model || new URLSearchParams(window.location.search).get("print") !== "1") return;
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
  }, [model]);

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <style>{examReportPrintCss(model?.title ?? "Entrance Examination Report")}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 sm:px-0">
        <Link href="/exams" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to Written exams
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground lg:inline">For PDF, choose “Save as PDF” in the print window.</span>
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
      ) : (
        <ExamReportDocument m={model} />
      )}
    </div>
  );
}
