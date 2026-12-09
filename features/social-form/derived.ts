import { differenceInYears } from "date-fns";
import { labelFor, MAJOR_OPTS } from "@/features/social-form/labels";
import { MAX_ELIGIBLE_AGE, MIN_ELIGIBLE_AGE } from "@/lib/constants";
import type { StudentListItem } from "@/services/studentService";

/** Shared by the Finalist page and its Report tab so both read a student's
 * age/major the same way — sourced from social_assessments, which only
 * FINALIST_SELECT populates with age/major (see studentService). */
export function getLatestVisit(student: Pick<StudentListItem, "social_assessments">) {
  return [...student.social_assessments].sort((a, b) => b.visit_number - a.visit_number)[0] ?? null;
}

/**
 * Age today, calculated from the date of birth: the one on the student's
 * application form when they filled it in (what the Finalist page shows as
 * DOB), else the student record. Only without any DOB does it fall back to
 * the age the home visitor wrote on the most recent social form visit.
 */
export function getAge(student: Pick<StudentListItem, "dob" | "social_assessments" | "application_info">, today = new Date()): number | null {
  const dob = ageFromDob(student.application_info?.dob || student.dob, today);
  if (dob !== null) return dob;
  return getLatestVisit(student)?.age ?? null;
}

/** Whole years between a YYYY-MM-DD birth date and today (local dates, so no time-zone shift); null if invalid. */
export function ageFromDob(dob: string | null | undefined, today = new Date()): number | null {
  const m = dob ? /^(\d{4})-(\d{2})-(\d{2})/.exec(dob) : null;
  if (!m) return null;
  const birth = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(birth.getTime()) || birth > today) return null;
  const age = differenceInYears(today, birth);
  return age < 120 ? age : null;
}

/** Academic major/track reported on the most recent social form visit. */
export function getMajor(student: Pick<StudentListItem, "social_assessments">): string | null {
  return labelFor(MAJOR_OPTS, getLatestVisit(student)?.major);
}

/** yes = has a certificate (any level), no = doesn't have one, none = question left empty. */
export type PovertyCertificateStatus = "yes" | "no" | "none";

/**
 * The social form's "Poverty Certificate?" is free text ("Yes", "Yes 2", "2",
 * "Level 1", "No, doesn't have", "Used to have poor card", ...). Any yes-answer
 * or level number means they have one; anything else written (no, used to
 * have, ...) means they don't have one now.
 */
export function getPovertyCertificateStatus(
  student: Pick<StudentListItem, "social_assessments">,
): PovertyCertificateStatus {
  const value = getLatestVisit(student)?.poverty_certificate?.trim().toLowerCase() ?? "";
  if (!value) return "none";
  if (/^(yes|y\b|\d|level|lv)/.test(value)) return "yes";
  return "no";
}

export function isAgeOutOfRange(age: number | null): boolean {
  return age != null && (age < MIN_ELIGIBLE_AGE || age > MAX_ELIGIBLE_AGE);
}
