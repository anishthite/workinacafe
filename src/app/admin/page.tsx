"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { messageOf, post } from "@/lib/api";
import { findCafe } from "@/lib/cafes";

type Entry = { id: string; created_at: number; name?: string; address?: string; hood?: string; lng?: number; lat?: number; site?: string | null; cafe?: string; kind?: string; note?: string | null };
type Queue = Record<"cafes" | "notes" | "reports", Entry[]>;

const SECTIONS = [
  { type: "cafes", title: "New cafés", approve: "Put on the map" },
  { type: "notes", title: "Notes", approve: "Publish" },
  { type: "reports", title: "Reports", approve: "Accept" },
] as const;

export default function Admin() {
  const [token, setToken] = useState("");
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    const response = await fetch("/api/admin", { headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error ?? "Couldn’t load the queue.");
    setQueue(result);
  };
  const attempt = (run: () => Promise<void>) => {
    setError("");
    run().catch((problem) => setError(messageOf(problem)));
  };

  return (
    <main className="h-dvh overflow-y-auto">
      <div className="mx-auto max-w-2xl px-5 py-10">
        <h1 className="font-heading text-3xl">Review queue</h1>
        {error && <p className="mt-3 text-destructive" role="alert">{error}</p>}

        {!queue && (
          <form
            className="mt-5 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              attempt(load);
            }}
          >
            <Input aria-label="Admin token" autoComplete="current-password" className="h-11" onChange={(event) => setToken(event.target.value)} placeholder="Admin token" type="password" value={token} />
            <Button className="h-11 px-5" disabled={!token} type="submit">
              Open
            </Button>
          </form>
        )}

        {queue &&
          SECTIONS.map(({ type, title, approve }) => (
            <section className="mt-8" key={type}>
              <h2 className="font-heading text-xl">
                {title} ({queue[type].length})
              </h2>
              {queue[type].length === 0 && <p className="mt-1 text-muted-foreground">Nothing waiting.</p>}
              <ul className="mt-3 grid gap-2">
                {queue[type].map((entry) => (
                  <li className="rounded-2xl bg-card p-4" key={entry.id}>
                    <p className="font-semibold">
                      {entry.name ?? findCafe(entry.cafe ?? "")?.name ?? entry.cafe}
                      {entry.kind === "closed" && ": reported as closed for good"}
                      {entry.kind === "wrong" && ": something’s wrong"}
                    </p>
                    {entry.address && (
                      <p className="text-muted-foreground">
                        {entry.address}, {entry.hood}{" "}
                        <a className="underline" href={`https://www.google.com/maps/search/?api=1&query=${entry.lat},${entry.lng}`} rel="noreferrer" target="_blank">
                          Check the pin
                        </a>
                      </p>
                    )}
                    {entry.site && <p className="break-all text-muted-foreground">{entry.site}</p>}
                    {entry.note && <p className="mt-1">{entry.note}</p>}
                    <div className="mt-3 flex gap-2">
                      {(["approved", "rejected"] as const).map((status) => (
                        <Button
                          className="h-10"
                          key={status}
                          onClick={() =>
                            attempt(async () => {
                              await post("/api/admin", { type, id: entry.id, status }, token);
                              await load();
                            })
                          }
                          variant={status === "approved" ? "default" : "ghost"}
                        >
                          {status === "approved" ? approve : "Reject"}
                        </Button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </main>
  );
}
