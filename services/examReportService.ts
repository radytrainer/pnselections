import { api } from "@/lib/api/client";
import type { ExamReportContent } from "@/features/exam-report/content";

export type SavedExamReport = { content: ExamReportContent; updatedAt: string | null; updatedBy: string | null };

export function getExamReport(cycleId: string) {
  return api.get<SavedExamReport>(`/api/v1/exam-report/${cycleId}`);
}

export function saveExamReport(cycleId: string, content: ExamReportContent) {
  return api.put<{ ok: boolean; updatedAt: string }>(`/api/v1/exam-report/${cycleId}`, { content });
}
