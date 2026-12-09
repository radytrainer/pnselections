import { api, buildUrl, sendRequest } from "@/lib/api/client";
import { BUNDLE_STUDENTS_KEY, type OfflineStudent } from "@/lib/offline/fallback";
import { getMeta, idbPutMany, setMeta, type CachedResponse } from "@/lib/offline/store";

export const BUNDLE_INFO_KEY = "bundle-info";
export type BundleInfo = { downloadedAt: string; studentCount: number; cycleId: string | null };

type Bundle = {
  generatedAt: string;
  cycleId: string | null;
  activeCycle: unknown;
  cycles: unknown[];
  provinces: unknown[];
  schools: unknown[];
  interviewCategories: unknown[];
  interviewCenters?: unknown[];
  interviewPassRule?: unknown;
  students: (OfflineStudent & {
    exam_results: unknown;
    interviews: { id: string } | null;
    social_assessments: { visit_number: number }[];
    /** The scholarship application link (null = none yet), as GET /students/:id/application returns it. */
    application: unknown;
  })[];
  interviewAnswers: Record<string, unknown[]>;
};

/** Pages Field Mode can open without internet (their HTML + JS is cached by public/sw.js). */
export const OFFLINE_PAGES = ["/field", "/field/social-form", "/field/interview", "/field/application", "/students", "/offline"];

/**
 * Downloads everything Field Mode needs and stores it under the exact URLs
 * the normal services request, so the existing pages and forms read it
 * transparently when offline (lib/api/client.ts#offlineRead).
 */
export async function downloadForOffline(onProgress?: (message: string) => void, firebaseUid?: string) {
  onProgress?.("Downloading students…");
  const bundle = await sendRequest<Bundle>("GET", buildUrl("/api/v1/offline/bundle"));

  onProgress?.(`Saving ${bundle.students.length} students on this device…`);
  const now = Date.now();
  const entries: [string, CachedResponse][] = [];
  const put = (path: string, data: unknown) => entries.push([buildUrl(path), { data, savedAt: now }]);

  put("/api/v1/lookups/cycles", bundle.cycles);
  put("/api/v1/lookups/cycles/active", bundle.activeCycle);
  put("/api/v1/lookups/provinces", bundle.provinces);
  put("/api/v1/lookups/schools", bundle.schools);
  put("/api/v1/interview-categories", bundle.interviewCategories);
  // Same URL the interview form requests (services/interviewCenterService listInterviewCenters).
  if (bundle.cycleId) entries.push([buildUrl("/api/v1/interview-centers", { cycleId: bundle.cycleId }), { data: bundle.interviewCenters ?? [], savedAt: now }]);
  // Same URL services/interviewService getInterviewPassRule requests.
  if (bundle.cycleId && bundle.interviewPassRule) entries.push([buildUrl("/api/v1/interview-pass-rule", { cycleId: bundle.cycleId }), { data: bundle.interviewPassRule, savedAt: now }]);

  for (const student of bundle.students) {
    const latest = [...student.social_assessments].sort((a, b) => b.visit_number - a.visit_number)[0] ?? null;
    put(`/api/v1/students/${student.id}`, student);
    put(`/api/v1/social-assessments/student/${student.id}/latest`, latest);
    put(`/api/v1/interviews/student/${student.id}`, student.interviews ?? null);
    // The application link + QR can be shown offline (creating a link needs internet).
    put(`/api/v1/students/${student.id}/application`, student.application ?? null);
    if (student.interviews) {
      put(`/api/v1/interviews/${student.interviews.id}/answers`, bundle.interviewAnswers[student.interviews.id] ?? []);
    }
  }
  await idbPutMany("responses", entries);
  await setMeta(BUNDLE_STUDENTS_KEY, bundle.students);

  onProgress?.("Saving filters and your profile…");
  await Promise.allSettled([
    api.get("/api/v1/ngos"),
    api.get("/api/v1/students/home-visitors", { cycleId: bundle.cycleId ?? undefined }),
    firebaseUid ? api.get(`/api/v1/users/by-firebase-uid/${encodeURIComponent(firebaseUid)}`) : Promise.resolve(),
  ]);

  onProgress?.("Saving the app for offline use…");
  const savedPages = await precachePages();
  await setMeta(PAGES_SAVED_KEY, { at: Date.now(), pages: savedPages } satisfies PagesSaved);
  // Loaded on demand by the application QR code; fetch it now so the service worker has it offline.
  await import("qrcode").catch(() => {});

  const info: BundleInfo = { downloadedAt: bundle.generatedAt, studentCount: bundle.students.length, cycleId: bundle.cycleId };
  await setMeta(BUNDLE_INFO_KEY, info);
  return info;
}

export function getBundleInfo() {
  return getMeta<BundleInfo>(BUNDLE_INFO_KEY);
}

export function getDownloadedStudents() {
  return getMeta<OfflineStudent[]>(BUNDLE_STUDENTS_KEY);
}

/** Updates one downloaded student (e.g. a link created online from Field Mode) so it's right offline too. */
export async function patchDownloadedStudent(id: string, patch: Record<string, unknown>) {
  const list = (await getDownloadedStudents()) ?? [];
  const next = list.map((s) => (s.id === id ? { ...s, ...patch } : s));
  await setMeta(BUNDLE_STUDENTS_KEY, next);
  return next;
}

/**
 * Loads each offline page and the JS/CSS it references while online, so the
 * service worker has them cached (navigations network-first, /_next/static
 * cache-first). Returns the pages that were saved.
 */
async function precachePages(pages: readonly string[] = OFFLINE_PAGES) {
  const assets = new Set<string>();
  const saved: string[] = [];
  for (const page of pages) {
    try {
      const res = await fetch(page, { credentials: "include" });
      if (!res.ok || res.redirected) continue;
      const html = await res.text();
      saved.push(page);
      // Paths may contain parentheses, e.g. /_next/static/chunks/app/(dashboard)/field/page-….js
      for (const match of html.matchAll(/\/_next\/static\/[^"'\s\\]+/g)) assets.add(match[0]);
    } catch {
      // best effort
    }
  }
  await Promise.allSettled(Array.from(assets).map((asset) => fetch(asset)));
  return saved;
}

/**
 * Saves one page outside Field Mode (e.g. /exams) for offline use when it's
 * opened online: if it isn't saved yet, or the saved copy is over a few hours
 * old. Does nothing without a service worker.
 */
export async function ensurePageOffline(page: string) {
  try {
    if (typeof caches === "undefined" || !navigator.serviceWorker?.controller || !navigator.onLine) return;
    const key = `page-saved:${page}`;
    const hit = await caches.match(page, { ignoreSearch: true, ignoreVary: true });
    const last = await getMeta<number>(key);
    if (hit && last && Date.now() - last < PAGES_REFRESH_MS) return;
    if ((await precachePages([page])).length) await setMeta(key, Date.now());
  } catch {
    // best effort
  }
}

const PAGES_SAVED_KEY = "offline-pages-saved";
type PagesSaved = { at: number; pages: string[] };
/** Re-save the pages at least this often, so an app update reaches devices that don't download again. */
const PAGES_REFRESH_MS = 6 * 60 * 60 * 1000;
let ensuring: Promise<void> | null = null;

/**
 * Keeps Field Mode's pages saved for offline use without a new download:
 * saves any page this device doesn't have yet (e.g. one added by an app
 * update after the last download) and refreshes them all every few hours.
 * Call while online; does nothing without a service worker.
 */
export function ensureOfflinePages(): Promise<void> {
  if (ensuring) return ensuring;
  ensuring = (async () => {
    if (typeof caches === "undefined" || typeof navigator === "undefined" || !navigator.serviceWorker?.controller || !navigator.onLine) return;
    const missing: string[] = [];
    for (const page of OFFLINE_PAGES) {
      const hit = await caches.match(page, { ignoreSearch: true, ignoreVary: true }).catch(() => undefined);
      if (!hit) missing.push(page);
    }
    const last = await getMeta<PagesSaved>(PAGES_SAVED_KEY);
    const stale = !last || Date.now() - last.at > PAGES_REFRESH_MS || OFFLINE_PAGES.some((p) => !last.pages.includes(p));
    if (!missing.length && !stale) return;
    const saved = await precachePages(stale ? OFFLINE_PAGES : missing);
    if (saved.length) await setMeta(PAGES_SAVED_KEY, { at: Date.now(), pages: stale ? saved : [...new Set([...(last?.pages ?? []), ...saved])] } satisfies PagesSaved);
  })()
    .catch(() => {})
    .finally(() => {
      ensuring = null;
    });
  return ensuring;
}
