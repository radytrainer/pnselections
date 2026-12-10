/**
 * What staff write or choose for the Information Sessions Report (saved per
 * cycle in is_reports.content, migration 0076). The numbers are calculated in
 * model.ts from the cycle's sessions and registrations; nothing here overrides them.
 */
import type { CustomSection, ReportPhoto } from "@/features/exam-report/content";

export type { CustomSection, ReportPhoto };

/** Free-text fields. `hint` = the placeholder. */
export const IS_TEXTS = {
  intro: {
    label: "Introduction",
    hint: "Why PNC runs Career Guidance and Information Sessions: reaching students in grade 12, explaining the scholarship and the IT programme, encouraging girls to apply…",
  },
  method: {
    label: "How the sessions were organised",
    hint: "Team and partners involved, schools visited, what was presented, how students registered (link / QR code)…",
  },
  summary_comment: { label: "Comments on the summary", hint: "Reach compared with last year, share of girls, provinces covered…" },
  sessions_comment: { label: "Comments on the sessions", hint: "Sessions that went especially well or badly and why…" },
  registrants_comment: { label: "Comments on who registered", hint: "Home provinces, grades and ages — anything unexpected?" },
  schools_comment: { label: "Comments on schools and partner NGOs", hint: "Schools and NGOs that sent many students, ones to visit next time…" },
  recommendations: {
    label: "Recommendations (one per line)",
    hint: "Start the sessions earlier in the school year\nVisit more schools in under-represented provinces\nInvite alumni to present…",
  },
  conclusion: { label: "Conclusion", hint: "Summary of the outreach and the next step: the written exam." },
} as const;
export type ISTextKey = keyof typeof IS_TEXTS;

export const IS_PHOTO_SLOTS = {
  cover: { label: "Cover photo", max: 1 },
  intro: { label: "Photos (Introduction)", max: 4 },
  sessions: { label: "Photos of the sessions", max: 6 },
  conclusion: { label: "Photos (Conclusion)", max: 2 },
} as const;
export type ISPhotoSlot = keyof typeof IS_PHOTO_SLOTS;

export type ISReportContent = {
  title?: string;
  subtitle?: string;
  preparedBy?: string;
  texts?: Partial<Record<ISTextKey, string>>;
  photos?: Partial<Record<ISPhotoSlot, ReportPhoto[]>>;
  custom?: CustomSection[];
};
