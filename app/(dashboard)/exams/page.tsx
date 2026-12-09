"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CloudOff, CloudUpload, Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CycleSelect } from "@/components/forms/CycleSelect";
import { OfflineNotice } from "@/components/offline/OfflineNotice";
import { PapersTab } from "@/components/exams/PapersTab";
import { CandidatesTab } from "@/components/exams/CandidatesTab";
import { PlanningTab } from "@/components/exams/PlanningTab";
import { ImportTab } from "@/components/exams/ImportTab";
import { AnalysisTab } from "@/components/exams/AnalysisTab";
import { RulesTab } from "@/components/exams/RulesTab";
import { ResultsTab } from "@/components/exams/ResultsTab";
import { ReportTab } from "@/components/exams/ReportTab";
import { useCycleFilter } from "@/hooks/useCycleFilter";
import { useOfflineStatus } from "@/hooks/useOfflineStatus";
import { useRole } from "@/hooks/useRole";
import { can } from "@/lib/rbac";
import type { ExamData } from "@/features/written-exam/scoring";
import { getExamData, setExamLock } from "@/services/writtenExamService";
import { syncSelectionProcess } from "@/features/written-exam/sync";
import { preloadSpreadsheetReader } from "@/components/exams/readSpreadsheet";
import { buildUrl, OfflineError } from "@/lib/api/client";
import { ensurePageOffline } from "@/lib/offline/bundle";
import { getCachedEntry, listOutbox, OUTBOX_EVENT } from "@/lib/offline/store";
import { syncOutbox } from "@/lib/offline/sync";

// Results first: it's what most people open the page for.
const TABS = [
  { value: "results", label: "Results" },
  { value: "candidates", label: "Candidates" },
  { value: "planning", label: "Planning" },
  { value: "papers", label: "Papers & keys" },
  { value: "import", label: "Import results" },
  { value: "analysis", label: "Question analysis" },
  { value: "rules", label: "Pass rules" },
  { value: "report", label: "Report" },
] as const;
type Tab = (typeof TABS)[number]["value"];
const TAB_KEY = "exams-tab";
/** Tabs that work offline (answer keys + ZipGrade imports are saved on the computer and synced later). */
const OFFLINE_EDIT_TABS: Tab[] = ["papers", "import"];

/** Exam changes saved on this computer and not sent yet. */
function usePendingExamChanges() {
  const [count, setCount] = useState({ waiting: 0, failed: 0 });
  useEffect(() => {
    const update = () =>
      listOutbox().then((items) => {
        const exam = items.filter((i) => i.path.startsWith("/api/v1/written-exams/"));
        setCount({ waiting: exam.filter((i) => i.status === "pending").length, failed: exam.filter((i) => i.status === "failed").length });
      });
    update();
    window.addEventListener(OUTBOX_EVENT, update);
    return () => window.removeEventListener(OUTBOX_EVENT, update);
  }, []);
  return count;
}

/**
 * Written exams: papers and answer keys per cycle, ZipGrade imports with a
 * review step, question analysis, adjustable pass rules and results.
 * Scores are calculated in the browser from the raw answers (features/written-exam).
 *
 * Offline (e.g. the exam computer at an exam center): shows the copy of the
 * cycle's data saved the last time the page was opened online. Answer keys
 * and ZipGrade imports still work — they're saved on the computer, scored
 * straight away and sent when the connection is back (lib/offline/queue.ts).
 */
export default function ExamsPage() {
  const { role, loading: roleLoading } = useRole();
  const { online } = useOfflineStatus();
  const { cycles, cycleId, setCycleId, loading: cyclesLoading } = useCycleFilter();
  const [data, setData] = useState<ExamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("results");
  /** Offline: when the copy being shown was saved. */
  const [savedAt, setSavedAt] = useState<number | null>(null);
  /** Offline, and this cycle was never opened online on this computer. */
  const [notSaved, setNotSaved] = useState(false);
  const pending = usePendingExamChanges();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY) as Tab | null;
      if (saved && TABS.some((t) => t.value === saved)) setTab(saved);
    } catch {
      // storage unavailable
    }
  }, []);

  const reload = useCallback(async () => {
    if (!cycleId) {
      setLoading(false);
      return;
    }
    try {
      const next = await getExamData(cycleId);
      setData(next);
      setNotSaved(false);
      if (navigator.onLine) {
        setSavedAt(null);
        // Keep the Selection Process exam numbers up to date (best effort, in the background).
        syncSelectionProcess(next).catch(() => {});
      } else {
        setSavedAt((await getCachedEntry(buildUrl("/api/v1/written-exams", { cycleId })))?.savedAt ?? null);
      }
    } catch (error) {
      if (error instanceof OfflineError) {
        setData(null);
        setNotSaved(true);
      } else toast.error(error instanceof Error ? error.message : "Failed to load exam data");
    } finally {
      setLoading(false);
    }
  }, [cycleId]);

  useEffect(() => {
    if (cyclesLoading) return;
    let cancelled = false;
    setLoading(true);
    setData(null);
    (async () => {
      if (online) {
        // Send anything scored offline first, so the server's data includes it.
        await syncOutbox().catch(() => {});
        // Keep this page and the spreadsheet reader on the computer for next time there's no internet.
        void ensurePageOffline("/exams");
        void preloadSpreadsheetReader();
      }
      if (!cancelled) await reload();
    })();
    return () => {
      cancelled = true;
    };
  }, [cyclesLoading, online, reload]);

  if (!roleLoading && !can(role, "enterExamScores")) {
    return <p className="text-sm text-muted-foreground">You don&apos;t have access to written exams.</p>;
  }

  const locked = data?.cycle.exam_rules_locked ?? false;
  const canEdit = can(role, "enterExamScores") && !locked;
  /** Offline only the answer keys and imports can change; the other tabs are read-only. */
  const canEditTab = (t: Tab) => canEdit && (online || OFFLINE_EDIT_TABS.includes(t));

  function changeTab(v: Tab) {
    setTab(v);
    try {
      localStorage.setItem(TAB_KEY, v);
    } catch {
      // storage unavailable
    }
  }

  async function toggleLock() {
    if (!cycleId) return;
    const next = !locked;
    if (!next && role !== "super_admin") return;
    try {
      await setExamLock(cycleId, next);
      toast.success(next ? "Exam results locked" : "Exam results unlocked");
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to change the lock");
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Written exams</h1>
          <p className="text-sm text-muted-foreground">
            Candidates, exam centers, answer keys, ZipGrade results, question analysis and pass rules for the selected cycle.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && online && (role === "super_admin" || (role === "program_manager" && !locked)) && (
            <Button variant="outline" onClick={toggleLock}>
              {locked ? <LockOpen /> : <Lock />}
              {locked ? "Unlock results" : "Lock results"}
            </Button>
          )}
          <CycleSelect cycles={cycles} value={cycleId} onChange={setCycleId} className="w-full sm:w-56" />
        </div>
      </div>

      {locked && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            Results for this cycle are locked. Keys, imports and pass rules can&apos;t be changed until a Super Admin unlocks them.
          </p>
        </div>
      )}

      {!online && data && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
          <CloudOff className="mt-0.5 size-4 shrink-0" />
          <p>
            <b>Offline</b> — showing the copy saved on this computer
            {savedAt ? ` on ${new Date(savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}. You can still
            upload answer keys and import ZipGrade results: they&apos;re scored straight away and sent when you&apos;re back online. Other
            changes need internet.
          </p>
        </div>
      )}

      {pending.waiting > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <CloudUpload className="size-4 shrink-0" />
          <p>
            {pending.waiting} exam change{pending.waiting === 1 ? "" : "s"} saved on this computer{" "}
            {online ? "— sending now…" : "— will be sent when you're back online."}
          </p>
        </div>
      )}
      {pending.failed > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <AlertTriangle className="size-4 shrink-0" />
          <p>
            {pending.failed} exam change{pending.failed === 1 ? " was" : "s were"} refused by the server (for example, results were locked
            meanwhile). Open the sync status at the top of the page to see why, retry or discard.
          </p>
        </div>
      )}

      {!online && notSaved ? (
        <OfflineNotice message="This cycle's exam data isn't saved on this computer yet. Open Written exams once while online (with this cycle selected) — after that it works without internet." />
      ) : !cyclesLoading && !cycleId ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Create a selection cycle first (Configuration → Cycles), then set up its exam papers here.
        </p>
      ) : loading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-full max-w-xl" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => changeTab(v as Tab)}>
          <div className="overflow-x-auto [scrollbar-width:none]">
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="candidates" className="mt-4">
            <CandidatesTab data={data} canEdit={canEditTab("candidates")} reload={reload} />
          </TabsContent>
          <TabsContent value="planning" className="mt-4">
            <PlanningTab data={data} canEdit={canEditTab("planning")} reload={reload} />
          </TabsContent>
          <TabsContent value="papers" className="mt-4">
            <PapersTab data={data} canEdit={canEditTab("papers")} reload={reload} />
          </TabsContent>
          <TabsContent value="import" className="mt-4">
            {/* After an import, show the results. */}
            <ImportTab data={data} canEdit={canEditTab("import")} reload={reload} onImported={() => changeTab("results")} />
          </TabsContent>
          <TabsContent value="analysis" className="mt-4">
            <AnalysisTab data={data} canEdit={canEditTab("analysis")} reload={reload} />
          </TabsContent>
          <TabsContent value="rules" className="mt-4">
            <RulesTab data={data} canEdit={canEditTab("rules")} reload={reload} />
          </TabsContent>
          <TabsContent value="results" className="mt-4">
            <ResultsTab data={data} canEdit={canEditTab("results")} reload={reload} />
          </TabsContent>
          <TabsContent value="report" className="mt-4">
            {online ? <ReportTab data={data} /> : <OfflineNotice message="The report needs an internet connection." />}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
