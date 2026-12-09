import { api, ApiError } from "@/lib/api/client";
import type { Database } from "@/types/database.types";
import { POOR_LEVELS } from "@/lib/constants";

export type Student = Database["public"]["Tables"]["students"]["Row"];
export type StudentInsert = Database["public"]["Tables"]["students"]["Insert"];
export type StudentUpdate = Database["public"]["Tables"]["students"]["Update"];

export type StudentListItem = Student & {
  /** Finalists list only: DOB/address the student entered on their scholarship application form, if any. */
  application_info?: {
    dob: string | null;
    village: string | null;
    commune: string | null;
    district: string | null;
    province: string | null;
  } | null;
  /** Students list: the interview record's outcome, if interviewed. */
  interview_summary?: { recommendation: "A1" | "A2" | "not_recommended" | null; interview_date: string | null } | null;
  /** Students list: the scholarship application link (0068), if one was created. */
  application_summary?: { created_at: string; submitted_at: string | null; link_open: boolean; expires_at: string | null } | null;
  /** Name of the student's interview center (migration 0058), if assigned. */
  interview_center_name?: string | null;
  /** Written-exam center, from the linked exam candidate (migration 0060). */
  exam_center_id?: string | null;
  exam_center_name?: string | null;
  provinces: { name_en: string } | null;
  school_partners: { school_name: string } | null;
  ngo_partners: { organization_name: string } | null;
  committee_decisions: { decision: string | null; poor_level: string | null; rejection_reason?: string | null } | null;
  // Just enough to answer "did the current user record this student's
  // social form" (lib/rbac.ts#sendToCommittee) and to show the latest
  // home visitor's name in the students list. `age`/`major` are only
  // populated for callers that ask for them (see FINALIST_SELECT) — the
  // home visitor's reported age (fallback when dob is unknown) and academic
  // major/track.
  social_assessments: {
    visitor_id: string | null;
    visitor_name: string | null;
    visit_number: number;
    /** Students list only. */
    visit_date?: string | null;
    final_score?: number | null;
    category?: "very_poor" | "poor" | "medium" | "relatively_well_off" | null;
    age?: number | null;
    major?: "science" | "social_science" | null;
    poverty_certificate?: string | null;
  }[];
  student_documents: { doc_type: string; file_path: string; uploaded_at: string }[];
};

type ExamResult = Database["public"]["Tables"]["exam_results"]["Row"];
type Interview = Database["public"]["Tables"]["interviews"]["Row"];
type SocialAssessment = Database["public"]["Tables"]["social_assessments"]["Row"];
type CommitteeDecision = Database["public"]["Tables"]["committee_decisions"]["Row"];
type StudentDocument = Pick<
  Database["public"]["Tables"]["student_documents"]["Row"],
  "doc_type" | "file_path" | "uploaded_at"
>;

export type StudentDetail = Student & {
  provinces: { name_en: string } | null;
  school_partners: { school_name: string } | null;
  // exam_results/interviews/committee_decisions all have a `unique`
  // constraint on student_id, so the API embeds them as a single to-one
  // object (or null) rather than an array. social_assessments/
  // student_documents have no such constraint, so they stay arrays.
  exam_results: ExamResult | null;
  interviews: Interview | null;
  social_assessments: SocialAssessment[];
  student_documents: StudentDocument[];
  committee_decisions: CommitteeDecision | null;
};

export type StudentFilters = {
  cycleId?: string;
  provinceId?: string;
  status?: string;
  gender?: string;
  homeVisitor?: string;
  // Multiple ids because some NGOs have more than one ngo_partners record
  // under the identical name (duplicate data entry) — filtering by name
  // means matching all of them, see listNgoFilterOptions.
  ngoIds?: string[];
  search?: string;
  /** Hide students out of the process (failed the written exam or the interview). */
  hideOut?: boolean;
  /** An interview center id, or "__none__" for students without one. */
  interviewCenterId?: string;
  /** A written-exam center id, or "__none__" for students without one. */
  examCenterId?: string;
  /** Students page tab, optionally narrowed by a step of that stage (see STUDENT_STAGES). */
  stage?: StudentStage;
  step?: string;
  page?: number;
  pageSize?: number;
};

function filterQuery(filters: Omit<StudentFilters, "page" | "pageSize">) {
  return {
    cycleId: filters.cycleId,
    provinceId: filters.provinceId,
    status: filters.status,
    gender: filters.gender,
    homeVisitor: filters.homeVisitor,
    ngoIds: filters.ngoIds,
    search: filters.search,
    hideOut: filters.hideOut ? "1" : undefined,
    interviewCenterId: filters.interviewCenterId,
    examCenterId: filters.examCenterId,
    stage: filters.stage,
    step: filters.stage ? filters.step : undefined,
  };
}

/** Students page tabs after "All students", in pipeline order, each with its steps (the API's STAGE_STEPS). */
export const STUDENT_STAGES = {
  interview: { label: "Interview", steps: { todo: "To do", passed: "Passed", failed: "Failed" } },
  application: { label: "Application form", steps: { none: "No link yet", open: "Link sent", submitted: "Submitted" } },
  social: { label: "Social form", steps: { todo: "To visit", done: "Visited" } },
} as const;
export type StudentStage = keyof typeof STUDENT_STAGES;

/** Students per tab ("all", "interview", …) and per step ("interview.todo", …), under the other filters. */
export type StudentStageCounts = Record<string, number>;

export function getStudentStageCounts(filters: Omit<StudentFilters, "page" | "pageSize" | "stage" | "step" | "hideOut">) {
  return api.get<StudentStageCounts>("/api/v1/students/stage-counts", filterQuery(filters));
}

export type StudentExamCenter = { id: string; name: string; students: number };

/** The cycle's written-exam centers with how many students each has (Students filter). */
export function listStudentExamCenters(cycleId: string) {
  return api.get<StudentExamCenter[]>("/api/v1/students/exam-centers", { cycleId });
}

export async function listStudents(filters: StudentFilters) {
  return api.get<{ data: StudentListItem[]; total: number; page: number; pageSize: number }>("/api/v1/students", {
    ...filterQuery(filters),
    page: filters.page ?? 1,
    pageSize: filters.pageSize ?? 25,
  });
}

export type StudentGenderCounts = { male: number; female: number; other: number; total: number };

/**
 * Male/female/other counts across every student matching the current
 * filters (not just the current page) — same filter set as listStudents,
 * minus pagination and gender, so the counts stay in sync with the filtered list.
 */
export async function getStudentGenderCounts(
  filters: Omit<StudentFilters, "page" | "pageSize">,
): Promise<StudentGenderCounts> {
  return api.get<StudentGenderCounts>("/api/v1/students/gender-counts", filterQuery(filters));
}

/**
 * Distinct home visitor names that appear in social assessments, for the filter dropdown.
 * Scoped to non-deleted students only.
 */
export async function listHomeVisitors(cycleId?: string): Promise<string[]> {
  return api.get<string[]>("/api/v1/students/home-visitors", { cycleId });
}

/**
 * Students the committee has decided on, for the Finalist page's two tabs.
 * "selected" is ordered A+ → B- (worst-off first); "waitlisted" has no
 * committee-defined order so it's left alphabetical by name.
 */
export async function listFinalists(decision: "selected" | "waitlisted" | "rejected", cycleId?: string) {
  const list = await api.get<StudentListItem[]>("/api/v1/students/finalists", { decision, cycleId });

  if (decision === "selected") {
    list.sort((a, b) => {
      const aIndex = POOR_LEVELS.indexOf(a.committee_decisions?.poor_level as never);
      const bIndex = POOR_LEVELS.indexOf(b.committee_decisions?.poor_level as never);
      return (aIndex === -1 ? POOR_LEVELS.length : aIndex) - (bIndex === -1 ? POOR_LEVELS.length : bIndex);
    });
  }

  return list;
}

export async function getStudent(id: string) {
  return api.get<StudentDetail>(`/api/v1/students/${id}`);
}

export class DuplicateStudentError extends Error {
  constructor(public existing: { id: string; student_code: string; first_name: string; last_name: string }) {
    super(
      `This looks like a duplicate of ${existing.first_name} ${existing.last_name} (${existing.student_code}) — every field matches an existing student.`,
    );
    this.name = "DuplicateStudentError";
  }
}

/** The API runs the "every field matches" duplicate check and answers 409 with the existing record. */
function rethrowDuplicate(error: unknown): never {
  if (error instanceof ApiError && error.status === 409 && error.body?.duplicate) {
    throw new DuplicateStudentError(error.body.duplicate as DuplicateStudentError["existing"]);
  }
  throw error;
}

export async function createStudent(input: StudentInsert) {
  return api.post<Student>("/api/v1/students", input).catch(rethrowDuplicate);
}

export async function updateStudent(id: string, input: StudentUpdate) {
  return api.patch<Student>(`/api/v1/students/${id}`, input).catch(rethrowDuplicate);
}

export async function softDeleteStudent(id: string) {
  await api.delete(`/api/v1/students/${id}`);
}

export async function bulkSoftDeleteStudents(ids: string[]) {
  if (ids.length === 0) return;
  await api.post("/api/v1/students/bulk-delete", { ids });
}

/** Trash view — students soft-deleted via softDeleteStudent/bulkSoftDeleteStudents. */
export async function listDeletedStudents() {
  return api.get<StudentListItem[]>("/api/v1/students/trash");
}

export async function restoreStudent(id: string) {
  await api.post(`/api/v1/students/${id}/restore`);
}

/** Irreversible — erases the row (and cascades to exam/interview/social-form/committee records). RLS (0042) restricts this to super_admin regardless of what the UI shows. */
export async function permanentlyDeleteStudent(id: string) {
  await api.delete(`/api/v1/students/${id}/permanent`);
}

/**
 * Generates the next sequential student code for a cycle, e.g. ST-26-0123,
 * based on the highest existing sequence number (computed by the API).
 */
export async function generateStudentCode(cycleYear: number) {
  const { code } = await api.get<{ code: string }>("/api/v1/students/next-code", { year: cycleYear });
  return code;
}
