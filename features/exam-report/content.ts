/**
 * What staff write or choose for the Exam Report (saved per cycle in
 * exam_reports.content, migration 0074). The numbers are calculated in
 * model.ts from the cycle's exam data; nothing here overrides them.
 */

export type ReportPhoto = { path: string; caption?: string };

/** A section staff add themselves (title + text + photos), printed before the recommendations. */
export type CustomSection = { id: string; title: string; text: string; photos?: ReportPhoto[] };

/** Data sections that can be left out of the report. */
export const SECTIONS = [
  { key: "glance", label: "The exam at a glance" },
  { key: "rules", label: "Pass rules and failures" },
  { key: "subjects", label: "Subject performance" },
  { key: "distribution", label: "Score distribution" },
  { key: "gender", label: "Results by gender" },
  { key: "centers", label: "Results by exam center" },
  { key: "provinces", label: "Results by province" },
  { key: "top", label: "Top scorers (shows names)" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];

/** Free-text fields. `section` = where it prints; `hint` = the placeholder. */
export const TEXTS = {
  intro: {
    section: "intro",
    label: "Introduction",
    hint: "Purpose of the entrance exam: assessing readiness for intensive IT training — the foundational skills the PNC programme needs.",
  },
  method: {
    section: "intro",
    label: "How the exam was organised",
    hint: "Exam centers, dates, supervisors per room, ID checks, ZipGrade scanning, accommodations…",
  },
  glance_comment: { section: "glance", label: "Comments on participation", hint: "Turn-out compared with registrations, reasons for absence…" },
  rules_comment: {
    section: "rules",
    label: "Comments on the pass rules",
    hint: "Why each subject has its own minimum, and what the failure figures show (e.g. most candidates who failed missed only one subject).",
  },
  subjects_comment: {
    section: "subjects",
    label: "Score analysis",
    hint: "Strongest and weakest subject, how spread out the scores are, questions that need review…",
  },
  centers_comment: { section: "centers", label: "Comments on exam centers", hint: "Differences between exam centers and possible reasons." },
  provinces_comment: { section: "provinces", label: "Comments on provinces", hint: "Differences between provinces and possible reasons." },
  recommendations: {
    section: "recommendations",
    label: "Recommendations (one per line)",
    hint: "Review the threshold rationale each year\nPrepare practice material for weaker subjects\nCommunicate the pass rules to candidates in advance…",
  },
  conclusion: { section: "conclusion", label: "Conclusion", hint: "Summary of the exam stage and the next step for the candidates who passed." },
} as const;
export type TextKey = keyof typeof TEXTS;

export const PHOTO_SLOTS = {
  cover: { label: "Cover photo", max: 1 },
  intro: { label: "Photos of the exam (Introduction)", max: 4 },
  conclusion: { label: "Photos (Conclusion)", max: 2 },
} as const;
export type PhotoSlot = keyof typeof PHOTO_SLOTS;

export type ExamReportContent = {
  title?: string;
  subtitle?: string;
  preparedBy?: string;
  texts?: Partial<Record<TextKey, string>>;
  photos?: Partial<Record<PhotoSlot, ReportPhoto[]>>;
  custom?: CustomSection[];
  hidden?: SectionKey[];
  /** How many top scorers to list (default 10). */
  topCount?: number;
};

export const MAX_CUSTOM_PHOTOS = 2;
export const DEFAULT_TOP_COUNT = 10;
