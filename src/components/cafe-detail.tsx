"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Globe,
  Laptop,
  Navigation,
  Phone,
  PlugZap,
  Share2,
  Video,
  Volume1,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AnswerPicker } from "@/components/answer-picker";
import { OpenLabel } from "@/components/cafe-card";
import { Storefront } from "@/components/storefront";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { messageOf, post } from "@/lib/api";
import { ANSWERS, QUESTIONS, answerLabel, type Answers, type Cafe, type CheckSummary, type Community, type Question } from "@/lib/cafes";
import { formatTime, openState, type Now } from "@/lib/hours";
import { cn } from "@/lib/utils";

const ICONS: Record<Question, LucideIcon> = { wifi: Wifi, outlets: PlugZap, noise: Volume1, calls: Video, laptops: Laptop };
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const month = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function ago(time: number) {
  const days = Math.floor((Date.now() - time) / 86_400_000);
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30)} months ago`;
}

function CheckForm({ cafe, onDone, onCancel }: { cafe: Cafe; onDone: (community: Community) => void; onCancel: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const empty = !note.trim() && !Object.values(answers).some(Boolean);

  return (
    <form
      className="mt-5 rounded-2xl bg-secondary p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
          onDone(await post<Community>("/api/checks", { cafe: cafe.id, ...answers, note }));
          toast.success(note.trim() ? "Thanks! Your note shows up once it’s approved." : "Thanks! That helps the next person.");
        } catch (error) {
          toast.error(messageOf(error));
          setSaving(false);
        }
      }}
    >
      <h3 className="font-heading text-xl">How was it?</h3>
      <p className="mt-0.5 mb-4 text-sm text-muted-foreground">Skip anything you didn’t notice.</p>
      <AnswerPicker onChange={setAnswers} value={answers} />
      <label className="mt-4 grid gap-1.5 text-sm font-semibold">
        Anything else?
        <Textarea
          className="bg-card font-normal"
          maxLength={240}
          onChange={(event) => setNote(event.target.value)}
          placeholder="The back room has the good outlets"
          rows={2}
          value={note}
        />
      </label>
      <div className="mt-4 flex gap-2">
        <Button className="h-11 flex-1" disabled={empty || saving} type="submit">
          {saving ? "Saving…" : "Share with everyone"}
        </Button>
        <Button className="h-11" onClick={onCancel} variant="ghost">
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ReportForm({ cafe, onClose }: { cafe: Cafe; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const send = async (kind: "closed" | "wrong") => {
    setSending(true);
    try {
      await post("/api/reports", { cafe: cafe.id, kind, note });
      toast.success("Thanks. We’ll look into it.");
      onClose();
    } catch (error) {
      toast.error(messageOf(error));
      setSending(false);
    }
  };

  return (
    <form
      className="mt-3 grid gap-2 rounded-2xl bg-secondary p-4"
      onSubmit={(event) => {
        event.preventDefault();
        send("wrong");
      }}
    >
      <label className="grid gap-1.5 text-sm font-semibold text-foreground">
        What’s wrong?
        <Textarea className="bg-card font-normal" maxLength={240} onChange={(event) => setNote(event.target.value)} rows={2} value={note} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button className="h-10" disabled={!note.trim() || sending} type="submit">
          Send
        </Button>
        <Button className="h-10 bg-card" disabled={sending} onClick={() => send("closed")} variant="outline">
          It closed for good
        </Button>
        <Button className="h-10" onClick={onClose} variant="ghost">
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function CafeDetail({
  cafe,
  checks,
  now,
  onBack,
  onCommunity,
  onShare,
}: {
  cafe: Cafe;
  checks?: CheckSummary;
  now: Now | null;
  onBack: () => void;
  onCommunity: (community: Community) => void;
  onShare: () => void;
}) {
  const [form, setForm] = useState<"check" | "report" | null>(null);
  const [allHours, setAllHours] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => backRef.current?.focus({ preventScroll: true }), []);

  const state = openState(cafe.week, now);
  const known = QUESTIONS.filter((question) => cafe[question]);
  const unknown = QUESTIONS.filter((question) => !cafe[question]);
  const place = encodeURIComponent(`${cafe.name}, ${cafe.address || cafe.hood}, San Francisco`);
  const extras = [
    cafe.outdoor && "Outdoor seats",
    cafe.accessible && "Wheelchair accessible",
    cafe.accessible === false && "Not wheelchair accessible",
    cafe.takeaway && "Takeaway only",
  ].filter(Boolean);

  return (
    <article className="h-full overflow-y-auto overscroll-contain bg-card">
      <div
        className={cn(
          "relative flex h-52 items-end justify-center overflow-hidden transition-colors duration-500",
          state?.open === false ? "bg-[#54454b]" : "bg-[#f9d9a6] dark:bg-[#7a5136]",
        )}
      >
        <span
          className={cn(
            "absolute top-9 right-16 size-14 rounded-full",
            state?.open === false ? "bg-[#f6e6cf] shadow-[inset_-12px_-4px_0_#d9c4b4]" : "bg-[#fff1cf]",
          )}
        />
        <span className="absolute inset-x-0 bottom-0 h-4 bg-[#caa27c] dark:bg-[#4b3429]" />
        <Storefront cafe={cafe} className="relative mb-1 h-[184px]" open={state?.open ?? null} sign />
        <div className="absolute inset-x-3 top-3 flex justify-between">
          <Button aria-label="Back to all cafés" className="size-10 rounded-full bg-card shadow-sm hover:bg-card" onClick={onBack} ref={backRef} size="icon" variant="ghost">
            <ArrowLeft />
          </Button>
          <Button aria-label={`Share ${cafe.name}`} className="size-10 rounded-full bg-card shadow-sm hover:bg-card" onClick={onShare} size="icon" variant="ghost">
            <Share2 />
          </Button>
        </div>
      </div>

      <div className="px-5 pt-5 pb-10 md:px-6">
        <h2 className="font-heading text-[30px] leading-[1.1] text-balance">{cafe.name}</h2>
        <p className="mt-1.5 text-muted-foreground">{[cafe.address, cafe.hood].filter(Boolean).join(", ")}</p>

        {cafe.week && now ? (
          <div className="mt-2">
            <button
              aria-expanded={allHours}
              className="flex items-center gap-1 rounded outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => setAllHours(!allHours)}
              type="button"
            >
              <OpenLabel cafe={cafe} now={now} />
              <ChevronDown aria-hidden="true" className={cn("size-4 text-muted-foreground transition-transform", allHours && "rotate-180")} />
            </button>
            {allHours && (
              <dl className="mt-2 grid gap-1 rounded-2xl bg-secondary px-4 py-3 text-sm tabular-nums">
                {DAY_NAMES.map((name, day) => (
                  <div className={cn("flex justify-between gap-4", day === now.day && "font-semibold")} key={name}>
                    <dt>{name}</dt>
                    <dd>
                      {cafe.week![day].length === 0
                        ? "Closed"
                        : cafe.week![day].map(([from, to]) => (to - from >= 1440 ? "Open 24 hours" : `${formatTime(from)} to ${formatTime(to)}`)).join(", ")}
                    </dd>
                  </div>
                ))}
                <p className="mt-1 text-xs text-muted-foreground">
                  {cafe.hoursFrom === "website" ? "From the café’s website." : cafe.hoursFrom === "guide" ? "From a local guide." : "From OpenStreetMap."} Holidays may differ.
                </p>
              </dl>
            )}
          </div>
        ) : (
          !cafe.week && <p className="mt-2 text-muted-foreground">We don’t have hours for this one yet.</p>
        )}

        <div className="mt-5 flex gap-2">
          <a className={cn(buttonVariants(), "h-11 flex-1")} href={`https://www.google.com/maps/dir/?api=1&destination=${place}`} rel="noreferrer" target="_blank">
            <Navigation /> Directions
          </a>
          {cafe.site && (
            <a className={cn(buttonVariants({ variant: "secondary" }), "h-11 flex-1")} href={cafe.site} rel="noreferrer" target="_blank">
              <Globe /> Website
            </a>
          )}
          {cafe.phone && (
            <a aria-label={`Call ${cafe.name}`} className={cn(buttonVariants({ variant: "secondary" }), "h-11 w-12")} href={`tel:+1${cafe.phone}`}>
              <Phone />
            </a>
          )}
        </div>

        <section className="mt-8">
          <h3 className="font-heading text-xl">Working here</h3>
          {known.length > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {known.map((question) => {
                const Icon = ICONS[question];
                return (
                  <div className="flex items-center gap-3 rounded-2xl bg-secondary px-3.5 py-3" key={question}>
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" strokeWidth={1.75} />
                    <div>
                      <dt className="text-xs text-muted-foreground">{ANSWERS[question].label}</dt>
                      <dd className="leading-tight font-semibold">{answerLabel(question, cafe[question]!)}</dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          )}
          {extras.length > 0 && <p className="mt-3 text-[15px]">{extras.join(". ")}.</p>}
          {unknown.length > 0 && form !== "check" && (
            <p className="mt-3 text-[15px] text-muted-foreground">
              {known.length === 0
                ? "Nobody has told us what it’s like to work here. Have you been?"
                : `Still missing: ${unknown.map((question) => ANSWERS[question].label.replace(/^(?!Wi)./, (letter) => letter.toLowerCase())).join(", ")}.`}
            </p>
          )}
          {checks && (
            <p className="mt-2 text-sm text-muted-foreground">
              {checks.count} {checks.count === 1 ? "person has" : "people have"} checked this café, last {ago(checks.last)}.
            </p>
          )}
          {form === "check" ? (
            <CheckForm
              cafe={cafe}
              onCancel={() => setForm(null)}
              onDone={(community) => {
                setForm(null);
                onCommunity(community);
              }}
            />
          ) : (
            <Button className="mt-4 h-11 w-full border-primary text-primary hover:text-primary" onClick={() => setForm("check")} variant="outline">
              I’ve worked here
            </Button>
          )}
        </section>

        {(cafe.notes || checks?.notes.length) && (
          <section className="mt-8">
            <h3 className="font-heading text-xl">What people say</h3>
            <ul className="mt-3 grid gap-4">
              {cafe.notes?.map((note) => (
                <li key={note.url + note.text}>
                  <p className="text-[15px] leading-relaxed">{note.text}</p>
                  <a className="inline-flex items-center gap-0.5 text-[13px] text-muted-foreground underline-offset-4 hover:underline" href={note.url} rel="noreferrer" target="_blank">
                    Summarized from {note.source}, {month.format(new Date(note.date))}
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </a>
                </li>
              ))}
              {checks?.notes.map((note) => (
                <li key={note.at}>
                  <p className="text-[15px] leading-relaxed">{note.text}</p>
                  <p className="text-[13px] text-muted-foreground">A visitor, {ago(note.at)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="mt-8 border-t pt-4 text-[13px] text-muted-foreground">
          {form === "report" ? (
            <ReportForm cafe={cafe} onClose={() => setForm(null)} />
          ) : (
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <button className="underline underline-offset-4 hover:text-foreground" onClick={() => setForm("report")} type="button">
                Something’s wrong
              </button>
              {cafe.osm && (
                <a className="underline underline-offset-4 hover:text-foreground" href={`https://www.openstreetmap.org/${cafe.osm}`} rel="noreferrer" target="_blank">
                  See it on OpenStreetMap
                </a>
              )}
            </div>
          )}
        </footer>
      </div>
    </article>
  );
}
