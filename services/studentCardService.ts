import { api } from "@/lib/api/client";
import type { StudentCardSettings } from "@/features/student-cards/content";

export type SavedCardSettings = { content: StudentCardSettings; updatedAt: string | null; updatedBy: string | null };

export type CardStudent = {
  id: string;
  first_name: string;
  last_name: string;
  gender: string;
  student_code: string;
  photo_drive_url: string | null;
  photo_path: string | null;
  seq: number;
};

export function getCardSettings(cycleId: string) {
  return api.get<SavedCardSettings>(`/api/v1/student-cards/${cycleId}`);
}

export function saveCardSettings(cycleId: string, content: StudentCardSettings) {
  return api.put<{ ok: boolean; updatedAt: string }>(`/api/v1/student-cards/${cycleId}`, { content });
}

/** Gives Main List students their card numbers under the label (kept from then on) and returns the cards. */
export function getCardStudents(cycleId: string, label: string) {
  return api.post<CardStudent[]>(`/api/v1/student-cards/${cycleId}/numbers`, { label });
}
