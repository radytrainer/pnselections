"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, CloudDownload, CloudOff, ClipboardList, FileSignature, Loader2, MessageSquare, PenLine, QrCode, Search, Wifi } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApplicationLinkDialog } from "@/components/applications/ApplicationLinkDialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useOfflineStatus } from "@/hooks/useOfflineStatus";
import { useRole } from "@/hooks/useRole";
import { displayStudentStatus, hasPassedInterview, studentStatusLabel, STUDENT_STATUS_BADGE_CLASSES, type AppRole, type StudentStatus } from "@/lib/constants";
import { downloadForOffline, ensureOfflinePages, getBundleInfo, getDownloadedStudents, patchDownloadedStudent, type BundleInfo } from "@/lib/offline/bundle";
import { getStudentApplication } from "@/services/applicationService";
import type { OfflineStudent } from "@/lib/offline/fallback";
import { takeFlash } from "@/lib/offline/store";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
/** Select value for students with no province set. */
const NO_PROVINCE = "__none__";

const provinceOf = (s: OfflineStudent) => (s.provinces as { name_en?: string } | null)?.name_en ?? "";

type Stage = "interview" | "application" | "social";
const STAGES: { key: Stage; label: string; icon: typeof MessageSquare; empty: string }[] = [
  { key: "interview", label: "Interview", icon: MessageSquare, empty: "Every downloaded student has been interviewed." },
  { key: "application", label: "Application", icon: FileSignature, empty: "Every student who passed the interview has submitted the application form." },
  { key: "social", label: "Social form", icon: ClipboardList, empty: "Every student who passed the interview has a social form." },
];

type Application = { token: string; submitted_at: string | null } | null | undefined;
const applicationOf = (s: OfflineStudent) => s.application as Application;
const passed = (s: OfflineStudent) => hasPassedInterview(s.status, (s.elimination_reason as string | null) ?? null);

/** What still has to be done for this student, by stage (the download holds only students with work left). */
function needs(s: OfflineStudent, stage: Stage): boolean {
  if (stage === "interview") return s.status === "exam_completed";
  if (stage === "application") return passed(s) && !applicationOf(s)?.submitted_at;
  return passed(s) && (s.social_assessments?.length ?? 0) === 0;
}

/** Where each team starts. */
function defaultStage(role: AppRole | null, allowed: Stage[]): Stage | null {
  const preferred: Stage = role === "home_visit_team" ? "social" : "interview";
  return allowed.includes(preferred) ? preferred : (allowed[0] ?? null);
}

/**
 * Field Mode: the offline entry point for home-visit and interview teams.
 * (Exam scores need a connection — they're entered on the student's page.)
 * Download while online, then fill forms without internet; changes
 * are kept on the device and synced automatically when the connection
 * returns (see lib/offline/).
 */
export default function FieldModePage() {
  const { user } = useAuth();
  const { role } = useRole();
  const { online, pending, failed } = useOfflineStatus();
  const [info, setInfo] = useState<BundleInfo | null>(null);
  const [students, setStudents] = useState<OfflineStudent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [pickedStage, setPickedStage] = useState<Stage | null>(null);
  const [applicationFor, setApplicationFor] = useState<OfflineStudent | null>(null);
  /** Whether the application form page is saved on this device (false: it can't open offline yet). */
  const [formPageSaved, setFormPageSaved] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const [bundleInfo, list] = await Promise.all([getBundleInfo(), getDownloadedStudents()]);
    setInfo(bundleInfo ?? null);
    setStudents(list ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const flash = takeFlash();
    if (flash) toast.success(flash);
  }, [load]);

  useEffect(() => {
    if (typeof caches === "undefined") return;
    // Online, save it now if missing (e.g. downloaded before the form existed); then check.
    (online ? ensureOfflinePages() : Promise.resolve())
      .then(() => caches.match("/field/application", { ignoreSearch: true, ignoreVary: true }))
      .then((hit) => setFormPageSaved(!!hit))
      .catch(() => setFormPageSaved(null));
  }, [online, info]);

  async function handleDownload() {
    setDownloading("Starting…");
    try {
      const result = await downloadForOffline(setDownloading, user?.uid);
      toast.success(`${result.studentCount} students are now available offline on this device`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed");
    } finally {
      setDownloading(null);
    }
  }

  const pendingByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of [...pending, ...failed]) {
      if (item.studentId) map.set(item.studentId, (map.get(item.studentId) ?? 0) + 1);
    }
    return map;
  }, [pending, failed]);


  const canSocial = can(role, "enterHomeVisitData");
  const canInterview = can(role, "enterInterviewScores");
  const canApplication = can(role, "manageApplicationLinks");
  const stages = STAGES.filter((st) => (st.key === "interview" ? canInterview : st.key === "social" ? canSocial : canApplication));
  const stage = pickedStage && stages.some((st) => st.key === pickedStage) ? pickedStage : defaultStage(role, stages.map((st) => st.key));
  const stageCounts = useMemo(
    () => Object.fromEntries(STAGES.map((st) => [st.key, students.filter((s) => needs(s, st.key)).length])) as Record<Stage, number>,
    [students],
  );

  // Provinces present in the downloaded students (works offline — no lookup needed), with counts.
  const provinceOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      if (stage && !needs(s, stage)) continue;
      const name = provinceOf(s) || NO_PROVINCE;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => (a.name === NO_PROVINCE ? 1 : b.name === NO_PROVINCE ? -1 : a.name.localeCompare(b.name)));
  }, [students, stage]);

  const filtered = useMemo(() => {
    const q = search.trim().replace(/\s+/g, " ").toLowerCase();
    return students.filter((s) => {
      if (stage && !needs(s, stage)) return false;
      const p = provinceOf(s);
      if (province && (province === NO_PROVINCE ? p !== "" : p !== province)) return false;
      if (!q) return true;
      // Full name either way round, code, or province.
      return `${s.first_name} ${s.last_name}\n${s.last_name} ${s.first_name}\n${s.student_code}\n${p}`
        .toLowerCase()
        .includes(q);
    });
  }, [students, search, province, stage]);
  const downloadedAt = info ? new Date(info.downloadedAt) : null;
  const stale = downloadedAt ? Date.now() - downloadedAt.getTime() > 3 * 24 * 60 * 60 * 1000 : false;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Field Mode</h1>
        <p className="text-sm text-muted-foreground">
          Interviews, application forms (fill them in with the student, or show their QR code) and social forms without internet. The download holds only students with
          work left: not yet interviewed, or passed the interview with the application or social form still to do.
          Changes are saved on this device and sync automatically when you&apos;re back online.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              {online ? <Wifi className="size-4 text-green-600" /> : <CloudOff className="size-4 text-amber-600" />}
              {online ? "Online" : "Offline"}
            </CardTitle>
            <CardDescription>
              {downloadedAt
                ? `${info?.studentCount} students downloaded ${downloadedAt.toLocaleString()}`
                : "Nothing downloaded on this device yet."}
              {stale && " — download again to get the latest data."}
            </CardDescription>
            {(pending.length > 0 || failed.length > 0) && (
              <p className="text-sm">
                {pending.length > 0 && <span className="text-sky-700">{pending.length} change(s) waiting to sync. </span>}
                {failed.length > 0 && (
                  <span className="text-red-600">{failed.length} change(s) rejected — see the sync menu at the top.</span>
                )}
              </p>
            )}
          </div>
          <Button onClick={handleDownload} disabled={!online || downloading !== null}>
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <CloudDownload className="size-4" />}
            {downloading ?? (info ? "Download again" : "Download for offline")}
          </Button>
        </CardHeader>
        {!online && !info && loaded && (
          <CardContent className="text-sm text-amber-700">
            Connect to the internet once and press &quot;Download for offline&quot; before going to the field.
          </CardContent>
        )}
      </Card>

      {students.length > 0 && (
        <div className="space-y-3">
          {stages.length > 0 && stage && (
            <div className="-mx-1 overflow-x-auto px-1">
              <Tabs
                value={stage}
                onValueChange={(v) => {
                  setPickedStage(v as Stage);
                  setLimit(PAGE_SIZE);
                }}
              >
                <TabsList>
                  {stages.map((st) => (
                    <TabsTrigger key={st.key} value={st.key} className="gap-1.5 px-2.5">
                      <st.icon className="size-4" />
                      {st.label}
                      <span className="rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">{stageCounts[st.key]}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-sm">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search name or code"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(PAGE_SIZE);
                }}
              />
            </div>
            <Select
              value={province}
              onValueChange={(value) => {
                setProvince(value ?? "");
                setLimit(PAGE_SIZE);
              }}
            >
              <SelectTrigger className={cn("w-full sm:w-56", province && "border-primary/40 bg-primary/5")} aria-label="Filter by province">
                <SelectValue placeholder="All provinces">
                  {(value: string) =>
                    !value ? "All provinces" : value === NO_PROVINCE ? "No province" : value
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All provinces ({stage ? stageCounts[stage] : students.length})</SelectItem>
                {provinceOptions.map((p) => (
                  <SelectItem key={p.name} value={p.name}>
                    {p.name === NO_PROVINCE ? "No province" : p.name} ({p.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(search || province) && (
              <span className="text-sm text-muted-foreground sm:ml-1">
                {filtered.length} of {stage ? stageCounts[stage] : students.length}
              </span>
            )}
          </div>
          <ul className="divide-y rounded-lg border">
            {filtered.slice(0, limit).map((s) => {
              const status = displayStudentStatus(s.status as StudentStatus, (s.elimination_reason as string | null) ?? null);
              const waiting = pendingByStudent.get(s.id);
              const rowProvince = provinceOf(s);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {s.first_name} {s.last_name}
                      </span>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs", STUDENT_STATUS_BADGE_CLASSES[status])}>
                        {studentStatusLabel(status)}
                      </span>
                      {waiting && (
                        <Badge variant="outline" className="border-sky-300 text-sky-700">
                          {waiting} unsynced
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {s.student_code}
                      {rowProvince ? ` · ${rowProvince}` : ""}
                      {stage === "interview" && s.interview_center_name ? ` · ${String(s.interview_center_name)}` : ""}
                    </div>
                    {stage === "application" && (
                      <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                        {applicationOf(s) ? "Link sent — not submitted yet" : "Not started — fill the form with the student, or give them a link"}
                      </p>
                    )}
                    {stage === "social" && !applicationOf(s)?.submitted_at && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="size-3" /> Application not submitted
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stage === "interview" && (
                      <Link href={`/field/interview?studentId=${s.id}`} className={buttonVariants({ size: "sm" })}>
                        <MessageSquare className="size-3.5" /> Interview
                      </Link>
                    )}
                    {stage === "application" && (
                      <>
                        {!online && formPageSaved === false ? (
                          <Button
                            size="sm"
                            onClick={() =>
                              toast.error("The application form isn't saved on this device yet. Open Field Mode once with internet (or tap Download again), then it works offline.")
                            }
                          >
                            <PenLine className="size-3.5" /> Fill form
                          </Button>
                        ) : (
                          <Link href={`/field/application?studentId=${s.id}`} className={buttonVariants({ size: "sm" })}>
                            <PenLine className="size-3.5" /> Fill form
                          </Link>
                        )}
                        <Button size="sm" variant="outline" onClick={() => setApplicationFor(s)} disabled={!applicationOf(s) && !online}>
                          <QrCode className="size-3.5" /> {applicationOf(s) ? "Show QR" : "Create link"}
                        </Button>
                      </>
                    )}
                    {stage === "social" && (
                      <Link href={`/field/social-form?studentId=${s.id}`} className={buttonVariants({ size: "sm" })}>
                        <ClipboardList className="size-3.5" /> Social form
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="p-4 text-sm text-muted-foreground">
                {search || province ? "No students match." : (STAGES.find((st) => st.key === stage)?.empty ?? "No students match.")}
              </li>
            )}
          </ul>
          {filtered.length > limit && (
            <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
              Show more ({filtered.length - limit} more)
            </Button>
          )}
        </div>
      )}

      {applicationFor && (
        <ApplicationLinkDialog
          student={applicationFor}
          open
          onOpenChange={(o) => {
            if (o) return;
            const student = applicationFor;
            setApplicationFor(null);
            // A link may have been created/changed in the dialog: keep this device's copy current.
            if (online)
              getStudentApplication(student.id)
                .then((application) => patchDownloadedStudent(student.id, { application }))
                .then(setStudents)
                .catch(() => {});
          }}
          canManage={online}
        />
      )}

      <p className="text-xs text-muted-foreground">
        Student data downloaded here stays on this device until you sign out. Don&apos;t use Field Mode on a shared
        computer.
      </p>
    </div>
  );
}
