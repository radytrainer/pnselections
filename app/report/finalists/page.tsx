"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { listFinalists, type StudentListItem } from "@/services/studentService";
import { listCycles } from "@/services/lookupService";
import { FinalistReportDocument, type FinalistReportDoc } from "@/components/finalist/FinalistReportDocument";
import { VIEW_LABELS, analyse, listFor, type FinalistView } from "@/features/finalist-report/model";

/**
 * Printable Finalists report (Finalists → Report → PDF): A4 portrait, PN
 * letterhead, key figures, summary, charts, then the student list(s).
 * Opened with ?print=1, which brings up the print dialog — "Save as PDF"
 * gives the PDF. Rendering in the browser keeps Khmer names correct.
 * Query: ?cycle=<id, empty = all cycles>&view=selected|waitlisted|all
 */
export default function FinalistReportPrintPage() {
  const { user, loading: authLoading } = useAuth();
  const [doc, setDoc] = useState<FinalistReportDoc | null>(null);
  const [lists, setLists] = useState<{ selected: StudentListItem[]; waitlisted: StudentListItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [excelBusy, setExcelBusy] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) return setError("Please sign in to view this report.");
    const q = new URLSearchParams(window.location.search);
    const cycleId = q.get("cycle") || undefined;
    const v = q.get("view");
    const view: FinalistView = v === "waitlisted" || v === "all" ? v : "selected";
    Promise.all([listFinalists("selected", cycleId), listFinalists("waitlisted", cycleId), listCycles()])
      .then(([selected, waitlisted, cycles]) => {
        const cycleLabel = cycleId ? (cycles.find((c) => c.id === cycleId)?.name ?? "Selection cycle") : "All selection cycles";
        setLists({ selected, waitlisted });
        setDoc({
          view,
          cycleLabel,
          generatedBy: user.displayName || user.email || "",
          generatedAt: new Date(),
          analysis: analyse(listFor(view, selected, waitlisted)),
          lists:
            view === "all"
              ? [
                  { title: VIEW_LABELS.selected, students: selected },
                  { title: VIEW_LABELS.waitlisted, students: waitlisted },
                ]
              : [{ title: VIEW_LABELS[view], students: view === "selected" ? selected : waitlisted }],
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the finalists"));
  }, [user, authLoading]);

  // Title = suggested PDF file name; print once the logo has loaded.
  useEffect(() => {
    if (!doc) return;
    const prev = document.title;
    document.title = `PNC Finalists Report - ${doc.cycleLabel} - ${VIEW_LABELS[doc.view]}`;
    let cancelled = false;
    if (new URLSearchParams(window.location.search).get("print") === "1") {
      const imgs = [...document.querySelectorAll<HTMLImageElement>(".fr-doc img")];
      Promise.all(
        imgs.map((img) =>
          img.complete ? Promise.resolve() : new Promise<void>((res) => { img.addEventListener("load", () => res(), { once: true }); img.addEventListener("error", () => res(), { once: true }); }),
        ),
      )
        .then(() => new Promise((r) => setTimeout(r, 300)))
        .then(() => !cancelled && window.print());
    }
    return () => {
      cancelled = true;
      document.title = prev;
    };
  }, [doc]);

  async function downloadExcel() {
    if (!doc || !lists) return;
    setExcelBusy(true);
    try {
      const { downloadFinalistWorkbook } = await import("@/features/finalist-report/excel");
      await downloadFinalistWorkbook(lists.selected, lists.waitlisted, doc.view, { cycleLabel: doc.cycleLabel, generatedAt: doc.generatedAt });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the Excel file");
    } finally {
      setExcelBusy(false);
    }
  }

  const footer = doc ? `Passerelles numériques Cambodia · Finalists Report · ${doc.cycleLabel} · Confidential`.replace(/["\\]/g, "") : "";

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <style>{`
        @page {
          size: A4;
          margin: 13mm 13mm 15mm;
          @bottom-left { content: "${footer}"; font: 7.5pt system-ui, sans-serif; color: #64748b; }
          @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 7.5pt system-ui, sans-serif; color: #64748b; }
        }
        @media print {
          html, body { background: #fff !important; }
          .fr-doc, .fr-doc * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 sm:px-0">
        <Link href="/finalist" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to finalists
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground lg:inline">For PDF, choose “Save as PDF” in the print window.</span>
          <Button variant="outline" onClick={downloadExcel} disabled={!doc || excelBusy}>
            {excelBusy ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Download Excel
          </Button>
          <Button onClick={() => window.print()} disabled={!doc}>
            <Download /> Download PDF
          </Button>
        </div>
      </div>

      <article className="mx-auto w-full max-w-[210mm] bg-white px-[13mm] py-[12mm] shadow-sm print:max-w-none print:px-0 print:py-0 print:shadow-none">
        {error ? (
          <p className="py-20 text-center text-sm text-rose-700">{error}</p>
        ) : !doc ? (
          <p className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
            <Loader2 className="size-4 animate-spin" /> Preparing the report…
          </p>
        ) : (
          <FinalistReportDocument doc={doc} />
        )}
      </article>
    </div>
  );
}
