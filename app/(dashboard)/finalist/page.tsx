"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, Award, BarChart3, Clock, Download, IdCard, Undo2, UserX } from "lucide-react";
import { listFinalists, updateStudent, type StudentListItem } from "@/services/studentService";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRole } from "@/hooks/useRole";
import { can } from "@/lib/rbac";
import { recordCommitteeDecision, sendToCommittee } from "@/services/committeeService";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ColumnDef } from "@tanstack/react-table";
import { ResponsiveDataTable, type ResponsiveColumnMeta } from "@/components/tables/ResponsiveDataTable";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CycleSelect } from "@/components/forms/CycleSelect";
import { SearchInput, matchesSearch } from "@/components/forms/SearchInput";
import { RoleGate } from "@/components/layout/RoleGate";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FinalistReportView } from "@/components/finalist/FinalistReportView";
import { useCycleFilter } from "@/hooks/useCycleFilter";
import { MAX_ELIGIBLE_AGE, MIN_ELIGIBLE_AGE, POOR_LEVELS, POOR_LEVEL_BADGE_CLASSES } from "@/lib/constants";
import {
  getAge,
  getMajor,
  isAgeOutOfRange,
} from "@/features/social-form/derived";
import { cn } from "@/lib/utils";
import { formatDob, getAddress, getDob } from "@/features/finalist-report/model";

async function exportFinalistsToExcel(
  selected: StudentListItem[],
  waitlisted: StudentListItem[],
  rejected: StudentListItem[],
  cycleLabel: string,
) {
  try {
    const { downloadFinalistWorkbook } = await import("@/features/finalist-report/excel");
    await downloadFinalistWorkbook(selected, waitlisted, "selected", { cycleLabel }, rejected, { listsOnly: true });
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Couldn't create the Excel file");
  }
}

type FinalistOutcome = "selected" | "waitlisted" | "rejected";

const MOVE_TARGET_META: Record<FinalistOutcome, { label: string; icon: typeof Award; verb: string; className?: string }> = {
  selected: { label: "Move to Main List", icon: Award, verb: "the main list" },
  waitlisted: { label: "Move to Waiting List", icon: Clock, verb: "the waiting list" },
  rejected: {
    label: "Move to Rejected List",
    icon: UserX,
    verb: "the rejected list",
    className: "text-red-600 hover:text-red-700",
  },
};

const BAC_II_GRADES = ["A", "B", "C", "D", "E", "F"] as const;
type BacIIGrade = (typeof BAC_II_GRADES)[number];
/** Select value for "not entered yet" (Select items need a string). */
const NO_GRADE = "none";

function BacIIGradeText({ grade }: { grade: BacIIGrade | null }) {
  if (!grade) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("font-semibold", grade === "F" && "text-red-600")}>
      {grade}
      {grade === "F" && <span className="ml-1 text-xs font-medium">(Fail)</span>}
    </span>
  );
}

/** BacII result: a dropdown for staff who can edit students, plain text for everyone else. */
function BacIIGradeCell({
  student,
  onSaved,
  canEdit,
}: {
  student: StudentListItem;
  onSaved: (studentId: string, grade: BacIIGrade | null) => void;
  canEdit: boolean;
}) {
  const [grade, setGrade] = useState<BacIIGrade | null>(student.bac_ii_grade ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setGrade(student.bac_ii_grade ?? null);
  }, [student.bac_ii_grade]);

  if (!canEdit) return <BacIIGradeText grade={grade} />;

  const change = async (next: string | null) => {
    const value = !next || next === NO_GRADE ? null : (next as BacIIGrade);
    if (value === grade) return;
    const previous = grade;
    setGrade(value);
    setSaving(true);
    try {
      await updateStudent(student.id, { bac_ii_grade: value });
      onSaved(student.id, value);
      toast.success(`BacII result for ${student.first_name} ${student.last_name} saved`);
    } catch (error) {
      setGrade(previous);
      toast.error(error instanceof Error ? error.message : "Failed to save BacII result");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Select value={grade ?? NO_GRADE} onValueChange={change} disabled={saving}>
      <SelectTrigger size="sm" className="w-24" aria-label={`BacII result for ${student.first_name} ${student.last_name}`}>
        <SelectValue>{(v: string) => <BacIIGradeText grade={v === NO_GRADE ? null : (v as BacIIGrade)} />}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_GRADE}>
          <span className="text-muted-foreground">Not set</span>
        </SelectItem>
        {BAC_II_GRADES.map((g) => (
          <SelectItem key={g} value={g}>
            <BacIIGradeText grade={g} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Asks for the (required) reason before moving a student to the Rejected List. */
function RejectDialog({
  student,
  onClose,
  onConfirm,
}: {
  student: StudentListItem | null;
  onClose: () => void;
  onConfirm: (student: StudentListItem, reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (student) setReason("");
  }, [student]);

  const submit = async () => {
    if (!student || !reason.trim()) return;
    setSaving(true);
    const ok = await onConfirm(student, reason.trim());
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog open={student !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Reject {student?.first_name} {student?.last_name}?
          </DialogTitle>
          <DialogDescription>They will move to the Rejected List. Explain why for the record.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="rejection-reason">Reason for rejection</Label>
          <Textarea
            id="rejection-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Family income is above the eligibility threshold"
            rows={4}
            maxLength={2000}
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={saving || !reason.trim()}>
            {saving ? "Rejecting..." : "Reject Student"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FinalistTable({
  data,
  emptyLabel,
  onChanged,
  onBacIISaved,
  moveTargets = [],
  showRejectionReason = false,
}: {
  data: StudentListItem[];
  emptyLabel: string;
  onChanged: () => void;
  onBacIISaved: (studentId: string, grade: BacIIGrade | null) => void;
  /** The other outcomes this table's students can be reclassified straight to, without a full committee re-review. */
  moveTargets?: FinalistOutcome[];
  showRejectionReason?: boolean;
}) {
  const [rejecting, setRejecting] = useState<StudentListItem | null>(null);
  // Once per table, not per row: hundreds of BacII cells each reading the role was most of the render cost.
  const { role } = useRole();
  const canEditBacII = can(role, "createEditStudents");

  const handleSendBack = async (student: StudentListItem) => {
    if (
      !window.confirm(
        `Send ${student.first_name} ${student.last_name} back to the committee? This clears their decision and poor level.`,
      )
    ) {
      return;
    }
    try {
      await sendToCommittee(student.id);
      toast.success("Sent back to committee");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send back to committee");
    }
  };

  const moveStudent = async (student: StudentListItem, target: FinalistOutcome, rejectionReason?: string) => {
    try {
      await recordCommitteeDecision({
        studentId: student.id,
        cycleId: student.cycle_id,
        decision: target,
        poorLevel: (student.committee_decisions?.poor_level ?? undefined) as (typeof POOR_LEVELS)[number] | undefined,
        rejectionReason,
      });
      toast.success(`Moved to ${MOVE_TARGET_META[target].verb}`);
      onChanged();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to move student");
      return false;
    }
  };

  const handleMoveTo = (student: StudentListItem, target: FinalistOutcome) => {
    if (target === "rejected") {
      setRejecting(student);
      return;
    }
    if (!window.confirm(`Move ${student.first_name} ${student.last_name} to ${MOVE_TARGET_META[target].verb}?`)) {
      return;
    }
    void moveStudent(student, target);
  };

  const columns: ColumnDef<StudentListItem>[] = [
    {
      id: "name",
      header: "Name",
      meta: { card: "title" } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => (
        <Link href={`/students/${row.original.id}`} className="font-medium hover:underline">
          {row.original.first_name} {row.original.last_name}
        </Link>
      ),
    },
    {
      id: "gender",
      header: "Gender",
      meta: { card: "detail" } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => <span className="capitalize">{row.original.gender}</span>,
    },
    {
      id: "age",
      header: "Age",
      meta: {
        card: "summary",
        cardCell: (student) => {
          const age = getAge(student);
          return age != null ? <AgeValue age={age} suffix=" yrs" /> : null;
        },
      } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => {
        const age = getAge(row.original);
        return age != null ? <AgeValue age={age} /> : "—";
      },
    },
    {
      id: "major",
      header: "Major",
      meta: { card: "summary", cardCell: (student) => getMajor(student) } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => getMajor(row.original) ?? "—",
    },
    {
      id: "bac_ii_grade",
      header: "BacII Result",
      meta: {
        card: "summary",
        cardCell: (student) => (
          <>
            BacII <BacIIGradeCell student={student} onSaved={onBacIISaved} canEdit={canEditBacII} />
          </>
        ),
      } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => <BacIIGradeCell student={row.original} onSaved={onBacIISaved} canEdit={canEditBacII} />,
    },
    {
      id: "ngo",
      header: "NGO",
      meta: { card: "detail" } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => row.original.ngo_partners?.organization_name ?? "—",
    },
    {
      id: "poor_level",
      header: "Poor Level",
      meta: {
        card: "summary",
        cardCell: (student) =>
          student.committee_decisions?.poor_level ? (
            <>
              Poor level
              <Badge className={cn(POOR_LEVEL_BADGE_CLASSES[student.committee_decisions.poor_level])}>
                {student.committee_decisions.poor_level}
              </Badge>
            </>
          ) : null,
      } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) =>
        row.original.committee_decisions?.poor_level ? (
          <Badge className={cn(POOR_LEVEL_BADGE_CLASSES[row.original.committee_decisions.poor_level])}>
            {row.original.committee_decisions.poor_level}
          </Badge>
        ) : (
          "—"
        ),
    },
    // ---- Shown when a row is expanded (desktop) / in the card details (phones) ----
    ...(showRejectionReason
      ? [
          {
            id: "rejection_reason",
            header: "Rejection Reason",
            meta: { card: "detail", tableDetail: true } satisfies ResponsiveColumnMeta<StudentListItem>,
            cell: ({ row }) => (
              <span className="whitespace-pre-wrap text-red-700">
                {row.original.committee_decisions?.rejection_reason || "—"}
              </span>
            ),
          } satisfies ColumnDef<StudentListItem>,
        ]
      : []),
    {
      id: "dob",
      header: "DOB",
      meta: { card: "detail", tableDetail: true } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => formatDob(getDob(row.original)) ?? "—",
    },
    {
      id: "phone",
      header: "Phone",
      meta: { card: "detail", tableDetail: true } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => row.original.phone || "—",
    },
    {
      id: "address",
      header: "Address",
      meta: { card: "detail", tableDetail: true } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => getAddress(row.original) ?? "—",
    },
    {
      id: "school",
      header: "School",
      meta: { card: "detail", tableDetail: true } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => row.original.school_partners?.school_name ?? "—",
    },
    {
      id: "actions",
      header: "",
      meta: { card: "actions", className: "w-px" } satisfies ResponsiveColumnMeta<StudentListItem>,
      cell: ({ row }) => {
        const student = row.original;
        return (
          <RoleGate capability="recordCommitteeDecision">
            <div className="flex items-center gap-1">
              {moveTargets.map((target) => {
                const { label, icon: MoveIcon, className } = MOVE_TARGET_META[target];
                return (
                  <Tooltip key={target}>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={label}
                          className={className}
                          onClick={() => handleMoveTo(student, target)}
                        />
                      }
                    >
                      <MoveIcon className="size-4" />
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                );
              })}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Send back to committee"
                      onClick={() => handleSendBack(student)}
                    />
                  }
                >
                  <Undo2 className="size-4" />
                </TooltipTrigger>
                <TooltipContent>Send Back to Committee</TooltipContent>
              </Tooltip>
            </div>
          </RoleGate>
        );
      },
    },
  ];

  return (
    <>
      <ResponsiveDataTable data={data} columns={columns} getRowId={(s) => s.id} empty={emptyLabel} />
      <RejectDialog
        student={rejecting}
        onClose={() => setRejecting(null)}
        onConfirm={(student, reason) => moveStudent(student, "rejected", reason)}
      />
    </>
  );
}

/** Age, flagged red with a warning icon when outside the eligible range. */
function AgeValue({ age, suffix = "" }: { age: number; suffix?: string }) {
  const flagged = isAgeOutOfRange(age);
  return (
    <span
      className={cn("inline-flex items-center gap-1", flagged && "font-semibold text-red-600")}
      title={flagged ? `Outside the ${MIN_ELIGIBLE_AGE}–${MAX_ELIGIBLE_AGE} eligible age range` : undefined}
    >
      {flagged && <AlertTriangle className="size-3.5" />}
      {age}
      {suffix}
    </span>
  );
}

/** Fields the finalist search looks in. */
function finalistSearchFields(s: StudentListItem) {
  return [
    `${s.first_name} ${s.last_name}`,
    s.student_code,
    getAddress(s),
    formatDob(getDob(s)),
    s.school_partners?.school_name,
    s.ngo_partners?.organization_name,
    s.gender,
    getMajor(s),
    s.committee_decisions?.poor_level,
    s.committee_decisions?.rejection_reason,
  ];
}

function ListSearch({
  value,
  onChange,
  shown,
  total,
}: {
  value: string;
  onChange: (value: string) => void;
  shown: number;
  total: number;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <SearchInput
        value={value}
        onChange={onChange}
        placeholder="Search name, code, province, school, NGO..."
        aria-label="Search finalists"
        className="sm:w-96"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {value ? `${shown} of ${total} students` : `${total} students`}
      </p>
    </div>
  );
}

export default function FinalistPage() {
  const { cycles, cycleId, setCycleId, loading: cyclesLoading } = useCycleFilter();
  const fetchSeq = useRef(0);
  const cycleLabel = cycleId ? (cycles.find((c) => c.id === cycleId)?.name ?? "Selection cycle") : "All selection cycles";
  const [selected, setSelected] = useState<StudentListItem[]>([]);
  const [waitlisted, setWaitlisted] = useState<StudentListItem[]>([]);
  const [rejected, setRejected] = useState<StudentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  // One search for all lists, so switching tabs keeps what you typed.
  const [search, setSearch] = useState("");
  const shownSelected = useMemo(
    () => selected.filter((s) => matchesSearch(search, finalistSearchFields(s))),
    [selected, search],
  );
  const shownWaitlisted = useMemo(
    () => waitlisted.filter((s) => matchesSearch(search, finalistSearchFields(s))),
    [waitlisted, search],
  );
  const shownRejected = useMemo(
    () => rejected.filter((s) => matchesSearch(search, finalistSearchFields(s))),
    [rejected, search],
  );

  const fetchData = useCallback(async () => {
    if (cyclesLoading) return;
    const seq = ++fetchSeq.current;
    setLoading(true);
    try {
      const [selectedList, waitlistedList, rejectedList] = await Promise.all([
        listFinalists("selected", cycleId || undefined),
        listFinalists("waitlisted", cycleId || undefined),
        listFinalists("rejected", cycleId || undefined),
      ]);
      if (seq !== fetchSeq.current) return;
      setSelected(selectedList);
      setWaitlisted(waitlistedList);
      setRejected(rejectedList);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load finalists");
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  }, [cycleId, cyclesLoading]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Patch the saved grade into whichever list holds the student, without refetching everything.
  const handleBacIISaved = useCallback((studentId: string, grade: BacIIGrade | null) => {
    const patch = (list: StudentListItem[]) =>
      list.map((s) => (s.id === studentId ? { ...s, bac_ii_grade: grade } : s));
    setSelected(patch);
    setWaitlisted(patch);
    setRejected(patch);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Finalists</h1>
          <p className="text-sm text-muted-foreground">
            Students the committee has decided on, grouped by outcome.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CycleSelect cycles={cycles} value={cycleId} allowAll onChange={setCycleId} className="min-w-0 flex-1 sm:w-48 sm:flex-none" />
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => exportFinalistsToExcel(selected, waitlisted, rejected, cycleLabel)}
          >
            <Download className="size-4" />
            Export to Excel
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading finalists...</p>
      ) : (
        <Tabs defaultValue="final">
          <TabsList>
            <TabsTrigger value="final" className="gap-1.5">
              <Award className="size-4" />
              Main List ({selected.length})
            </TabsTrigger>
            <TabsTrigger value="waiting" className="gap-1.5">
              <Clock className="size-4" />
              Waiting List ({waitlisted.length})
            </TabsTrigger>
            <TabsTrigger value="rejected" className="gap-1.5">
              <UserX className="size-4" />
              Rejected List ({rejected.length})
            </TabsTrigger>
            <TabsTrigger value="report" className="gap-1.5">
              <BarChart3 className="size-4" />
              Report
            </TabsTrigger>
          </TabsList>

          <TabsContent value="final" className="mt-4 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <ListSearch value={search} onChange={setSearch} shown={shownSelected.length} total={selected.length} />
              </div>
              <RoleGate capability="createEditStudents">
                {cycleId ? (
                  <Link
                    href={`/report/student-cards/${cycleId}`}
                    className={buttonVariants({ size: "sm", variant: "outline", className: "gap-1.5" })}
                  >
                    <IdCard className="size-4" />
                    Student cards
                  </Link>
                ) : (
                  <Button variant="outline" size="sm" disabled title="Choose a selection cycle first">
                    <IdCard className="size-4" />
                    Student cards
                  </Button>
                )}
              </RoleGate>
            </div>
            <FinalistTable
              data={shownSelected}
              emptyLabel={selected.length === 0 ? "No students selected yet." : `No students match "${search}".`}
              onChanged={fetchData}
              onBacIISaved={handleBacIISaved}
              moveTargets={["waitlisted", "rejected"]}
            />
          </TabsContent>
          <TabsContent value="report" className="mt-4">
            <FinalistReportView selected={selected} waitlisted={waitlisted} cycleId={cycleId} cycleLabel={cycleLabel} />
          </TabsContent>
          <TabsContent value="waiting" className="mt-4 space-y-4">
            <ListSearch value={search} onChange={setSearch} shown={shownWaitlisted.length} total={waitlisted.length} />
            <FinalistTable
              data={shownWaitlisted}
              emptyLabel={
                waitlisted.length === 0 ? "No students on the waiting list." : `No students match "${search}".`
              }
              onChanged={fetchData}
              onBacIISaved={handleBacIISaved}
              moveTargets={["selected", "rejected"]}
            />
          </TabsContent>
          <TabsContent value="rejected" className="mt-4 space-y-4">
            <ListSearch value={search} onChange={setSearch} shown={shownRejected.length} total={rejected.length} />
            <FinalistTable
              data={shownRejected}
              emptyLabel={rejected.length === 0 ? "No rejected students." : `No students match "${search}".`}
              onChanged={fetchData}
              onBacIISaved={handleBacIISaved}
              moveTargets={["selected", "waitlisted"]}
              showRejectionReason
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
