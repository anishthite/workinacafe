import { getCloudflareContext } from "@opennextjs/cloudflare";

import { QUESTIONS, findCafe, type Answers, type Cafe, type CheckSummary, type Community } from "@/lib/cafes";

const DAY = 86_400_000;
const LIMITS = { checks: 20, added_cafes: 5, reports: 10 } as const;

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export async function environment() {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

/** Runs a handler and turns RequestErrors into readable JSON. */
export async function respond(run: () => Promise<unknown>) {
  try {
    return Response.json(await run(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
    console.error(error);
    return Response.json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
  }
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) throw new RequestError("Wrong origin.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new RequestError("Send JSON.", 415);
  const text = await request.text();
  if (text.length > 4000) throw new RequestError("That’s too long.", 413);
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new RequestError("Couldn’t read that request.");
}

export function readText(value: unknown, label: string, { max, required = false }: { max: number; required?: boolean }) {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (required && !text) throw new RequestError(`${label} is missing.`);
  if (text.length > max) throw new RequestError(`${label} is too long. Keep it under ${max} characters.`);
  return text || null;
}

/**
 * Identifies a visitor for a day without storing their address: the hash is
 * salted and changes daily. Throws once they reach the daily limit for a table.
 */
export async function visitorWithin(request: Request, table: keyof typeof LIMITS) {
  const env = await environment();
  const address = request.headers.get("cf-connecting-ip") ?? "local";
  const day = new Date().toISOString().slice(0, 10);
  const bytes = new TextEncoder().encode(`${address}|${day}|${env.ADMIN_TOKEN ?? ""}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const visitor = [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");

  const row = await env.DB.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE visitor = ? AND created_at > ?`)
    .bind(visitor, Date.now() - DAY)
    .first<{ total: number }>();
  if ((row?.total ?? 0) >= LIMITS[table]) throw new RequestError("You’ve reached today’s limit. Come back tomorrow.", 429);
  return { db: env.DB, visitor };
}

/** The café must be one we list, or one a visitor added. */
export async function requireCafe(value: unknown) {
  const id = readText(value, "Café", { max: 120, required: true })!;
  if (findCafe(id)) return id;
  const { DB } = await environment();
  const row = await DB.prepare("SELECT id FROM added_cafes WHERE id = ? AND status != 'rejected'").bind(id).first();
  if (!row) throw new RequestError("We don’t have that café.", 404);
  return id;
}

export async function requireAdmin(request: Request) {
  const env = await environment();
  const given = new TextEncoder().encode(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
  const expected = new TextEncoder().encode(env.ADMIN_TOKEN ?? "");
  // Compare digests so timing says nothing about the token.
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", given), crypto.subtle.digest("SHA-256", expected)]);
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)];
  const same = x.reduce((difference, byte, index) => difference | (byte ^ y[index]), 0) === 0;
  if (!env.ADMIN_TOKEN || !same) throw new RequestError("Wrong token.", 401);
  return env.DB;
}

type CheckRow = Answers & { cafe: string; note: string | null; note_status: string; created_at: number };
type AddedRow = Pick<Cafe, "id" | "name" | "address" | "hood" | "lng" | "lat"> & { site: string | null };

function summarize(rows: CheckRow[]): CheckSummary {
  const summary: CheckSummary = {
    count: rows.length,
    last: rows[0].created_at,
    notes: rows
      .filter((row) => row.note && row.note_status === "approved")
      .slice(0, 5)
      .map((row) => ({ text: row.note!, at: row.created_at })),
  };
  for (const question of QUESTIONS) {
    // Most common of the ten latest answers; the newest wins a tie.
    const votes = new Map<string, number>();
    for (const row of rows.filter((item) => item[question]).slice(0, 10)) {
      votes.set(row[question]!, (votes.get(row[question]!) ?? 0) + 1);
    }
    const [winner] = [...votes].sort((a, b) => b[1] - a[1]);
    if (winner) Object.assign(summary, { [question]: winner[0] });
  }
  return summary;
}

export async function readCommunity(): Promise<Community> {
  const { DB } = await environment();
  const [checks, added, closed] = await Promise.all([
    DB.prepare("SELECT cafe, wifi, outlets, noise, calls, laptops, note, note_status, created_at FROM checks ORDER BY created_at DESC LIMIT 5000").all<CheckRow>(),
    DB.prepare("SELECT id, name, address, hood, lng, lat, site FROM added_cafes WHERE status = 'approved'").all<AddedRow>(),
    DB.prepare("SELECT DISTINCT cafe FROM reports WHERE kind = 'closed' AND status = 'approved'").all<{ cafe: string }>(),
  ]);

  const byCafe = new Map<string, CheckRow[]>();
  for (const row of checks.results) byCafe.set(row.cafe, [...(byCafe.get(row.cafe) ?? []), row]);

  return {
    cafes: added.results.map(({ site, ...cafe }) => ({ ...cafe, site: site ?? undefined, added: true })),
    closed: closed.results.map(({ cafe }) => cafe),
    checks: Object.fromEntries([...byCafe].map(([id, rows]) => [id, summarize(rows)])),
  };
}
