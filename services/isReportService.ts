import { api } from "@/lib/api/client";
import type { ISReportContent } from "@/features/is-report/content";

export type SavedISReport = { content: ISReportContent; updatedAt: string | null; updatedBy: string | null };

export function getISReport(cycleId: string) {
  return api.get<SavedISReport>(`/api/v1/is-report/${cycleId}`);
}

export function saveISReport(cycleId: string, content: ISReportContent) {
  return api.put<{ ok: boolean; updatedAt: string }>(`/api/v1/is-report/${cycleId}`, { content });
}
