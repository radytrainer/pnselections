import { Router } from "express";
import { z } from "zod";
import { asUser } from "../auth";
import { forbidden } from "../errors";
import { uuidParam } from "./util";

/**
 * Finalists → Main List → Student cards (migration 0077). Settings are saved
 * per cycle; card numbers are stored per student and label so a reprinted card
 * keeps the same ID.
 */
export const studentCardsRouter = Router();

/** Same roles that edit students and upload their photos. */
const EDITORS = ["super_admin", "program_manager", "selection_team"];

/** Main List = committee decision "selected"; students who declined don't get a card. */
const MAIN_LIST = `s.cycle_id = $1 and s.deleted_at is null and s.status <> 'declined'
  and exists (select 1 from committee_decisions cd where cd.student_id = s.id and cd.decision = 'selected')`;

studentCardsRouter.get("/student-cards/:cycleId", async (req, res) => {
  const cycleId = uuidParam(req, "cycleId");
  if (!EDITORS.includes(req.user?.role ?? "")) throw forbidden();
  const saved = await asUser(req, (db) =>
    db.one<{ content: unknown; updated_at: string; updated_by_name: string | null }>(
      `select c.content, c.updated_at, u.full_name as updated_by_name
         from student_card_settings c left join users u on u.id = c.updated_by where c.cycle_id = $1`,
      [cycleId],
    ),
  );
  res.json({
    content: saved?.content ?? {},
    updatedAt: saved?.updated_at ?? null,
    updatedBy: saved?.updated_by_name ?? null,
  });
});

const contentSchema = z.record(z.string().max(60), z.unknown()).refine((v) => JSON.stringify(v).length < 60_000, {
  message: "The card settings are too long to save",
});

studentCardsRouter.put("/student-cards/:cycleId", async (req, res) => {
  const cycleId = uuidParam(req, "cycleId");
  if (!EDITORS.includes(req.user?.role ?? "")) throw forbidden();
  const content = contentSchema.parse(req.body?.content ?? {});
  const updatedAt = await asUser(req, async (db) => {
    const r = await db.exec(
      `insert into student_card_settings (cycle_id, content, updated_by)
       values ($1, $2::jsonb, (select id from users where firebase_uid = $3))
       on conflict (cycle_id) do update set content = excluded.content, updated_by = excluded.updated_by
       returning updated_at`,
      [cycleId, JSON.stringify(content), req.user!.uid],
    );
    return r.rows[0]?.updated_at as Date | undefined;
  });
  res.json({ ok: true, updatedAt });
});

const labelSchema = z
  .string()
  .trim()
  .min(1, "Enter the generation label")
  .max(40)
  .regex(/^[A-Za-z0-9 _-]+$/, "Use letters, numbers, spaces, - or _ in the label");

/**
 * Gives every Main List student of the cycle a card number under the label
 * (first-name order; later additions get the next free number) and returns the
 * card list. Numbers already given are never changed.
 */
studentCardsRouter.post("/student-cards/:cycleId/numbers", async (req, res) => {
  const cycleId = uuidParam(req, "cycleId");
  if (!EDITORS.includes(req.user?.role ?? "")) throw forbidden();
  const label = labelSchema.parse(req.body?.label);
  const rows = await asUser(req, async (db) => {
    // Two people printing at once must not hand out the same number.
    await db.exec("select pg_advisory_xact_lock(hashtext('student_cards:' || $1))", [label]);
    await db.exec(
      `insert into student_cards (student_id, label, seq)
       select s.id, $2,
              coalesce((select max(c.seq) from student_cards c where c.label = $2), 0)
                + row_number() over (order by lower(s.first_name), lower(s.last_name), s.id)
         from students s
        where ${MAIN_LIST}
          and not exists (select 1 from student_cards c where c.student_id = s.id and c.label = $2)`,
      [cycleId, label],
    );
    return db.rows(
      `select s.id, s.first_name, s.last_name, s.gender, s.student_code, s.photo_drive_url, c.seq,
              (select d.file_path from student_documents d
                where d.student_id = s.id and d.doc_type = 'photo'
                order by d.uploaded_at desc limit 1) as photo_path
         from students s
         join student_cards c on c.student_id = s.id and c.label = $2
        where ${MAIN_LIST}
        order by c.seq`,
      [cycleId, label],
    );
  });
  res.json(rows);
});
