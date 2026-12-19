import { RequestError, readBody, requireAdmin, respond } from "@/server/community";

export const dynamic = "force-dynamic";

export const GET = (request: Request) =>
  respond(async () => {
    const db = await requireAdmin(request);
    const [cafes, notes, reports] = await Promise.all([
      db.prepare("SELECT id, name, address, hood, lng, lat, site, created_at FROM added_cafes WHERE status = 'pending' ORDER BY created_at").all(),
      db.prepare("SELECT id, cafe, note, created_at FROM checks WHERE note IS NOT NULL AND note_status = 'pending' ORDER BY created_at").all(),
      db.prepare("SELECT id, cafe, kind, note, created_at FROM reports WHERE status = 'pending' ORDER BY created_at").all(),
    ]);
    return { cafes: cafes.results, notes: notes.results, reports: reports.results };
  });

const UPDATES = {
  cafes: "UPDATE added_cafes SET status = ? WHERE id = ?",
  notes: "UPDATE checks SET note_status = ? WHERE id = ?",
  reports: "UPDATE reports SET status = ? WHERE id = ?",
};

export const POST = (request: Request) =>
  respond(async () => {
    const db = await requireAdmin(request);
    const { type, id, status } = await readBody(request);
    const update = typeof type === "string" && Object.hasOwn(UPDATES, type) ? UPDATES[type as keyof typeof UPDATES] : null;
    if (!update || typeof id !== "string" || (status !== "approved" && status !== "rejected")) throw new RequestError("Unknown action.");
    await db.prepare(update).bind(status, id).run();
    return { ok: true };
  });
