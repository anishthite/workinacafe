import { QUESTIONS, isAnswer } from "@/lib/cafes";
import { RequestError, readBody, readCommunity, readText, requireCafe, respond, visitorWithin } from "@/server/community";

export const POST = (request: Request) =>
  respond(async () => {
    const body = await readBody(request);
    const cafe = await requireCafe(body.cafe);
    const answers = QUESTIONS.map((question) => (isAnswer(question, body[question]) ? (body[question] as string) : null));
    const note = readText(body.note, "Your note", { max: 240 });
    if (!note && answers.every((answer) => answer === null)) throw new RequestError("Answer at least one question.");

    const { db, visitor } = await visitorWithin(request, "checks");
    await db.batch([
      // A second check on the same day replaces the first.
      db.prepare("DELETE FROM checks WHERE cafe = ? AND visitor = ?").bind(cafe, visitor),
      db
        .prepare("INSERT INTO checks (id, cafe, wifi, outlets, noise, calls, laptops, note, visitor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), cafe, ...answers, note, visitor, Date.now()),
    ]);
    return readCommunity();
  });
