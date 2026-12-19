import { RequestError, readBody, readText, requireCafe, respond, visitorWithin } from "@/server/community";

export const POST = (request: Request) =>
  respond(async () => {
    const body = await readBody(request);
    const cafe = await requireCafe(body.cafe);
    if (body.kind !== "closed" && body.kind !== "wrong") throw new RequestError("Say what’s wrong.");
    const note = readText(body.note, "Your note", { max: 240, required: body.kind === "wrong" });

    const { db, visitor } = await visitorWithin(request, "reports");
    await db
      .prepare("INSERT INTO reports (id, cafe, kind, note, visitor, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), cafe, body.kind, note, visitor, Date.now())
      .run();
    return { ok: true };
  });
