import { Router } from "express";
import { z } from "zod";
import { asUser } from "../auth";
import { forbidden } from "../errors";
import { uuidParam } from "./util";

/**
 * Information sessions → Report. Stores only what staff write (migration 0076);
 * the statistics are calculated in the browser from the cycle's sessions and
 * registrations.
 */
export const isReportRouter = Router();

/** Same roles as the Information sessions page (information_sessions RLS, 0061). */
const EDITORS = ["super_admin", "program_manager", "selection_team"];

isReportRouter.get("/is-report/:cycleId", async (req, res) => {
  const cycleId = uuidParam(req, "cycleId");
  if (!EDITORS.includes(req.user?.role ?? "")) throw forbidden();
  const saved = await asUser(req, (db) =>
    db.one<{ content: unknown; updated_at: string; updated_by_name: string | null }>(
      `select r.content, r.updated_at, u.full_name as updated_by_name
         from is_reports r left join users u on u.id = r.updated_by where r.cycle_id = $1`,
      [cycleId],
    ),
  );
  res.json({
    content: saved?.content ?? {},
    updatedAt: saved?.updated_at ?? null,
    updatedBy: saved?.updated_by_name ?? null,
  });
});

// Free-form JSON shaped by the page; cap its size.
const contentSchema = z.record(z.string().max(60), z.unknown()).refine((v) => JSON.stringify(v).length < 300_000, {
  message: "The report is too long to save",
});

isReportRouter.put("/is-report/:cycleId", async (req, res) => {
  const cycleId = uuidParam(req, "cycleId");
  if (!EDITORS.includes(req.user?.role ?? "")) throw forbidden();
  const content = contentSchema.parse(req.body?.content ?? {});
  const updatedAt = await asUser(req, async (db) => {
    const r = await db.exec(
      `insert into is_reports (cycle_id, content, updated_by)
       values ($1, $2::jsonb, (select id from users where firebase_uid = $3))
       on conflict (cycle_id) do update set content = excluded.content, updated_by = excluded.updated_by
       returning updated_at`,
      [cycleId, JSON.stringify(content), req.user!.uid],
    );
    return r.rows[0]?.updated_at as Date | undefined;
  });
  res.json({ ok: true, updatedAt });
});
