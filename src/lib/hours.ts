import { useSyncExternalStore } from "react";

import type { Week } from "@/lib/cafes";

export type Now = { day: number; minute: number };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  weekday: "short",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

function readClock(epochMinute: number): Now {
  const parts = Object.fromEntries(clock.formatToParts(epochMinute * 60000).map(({ type, value }) => [type, value]));
  return { day: DAYS.indexOf(parts.weekday), minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

let cached: { epoch: number; now: Now } | null = null;
function snapshot() {
  const epoch = Math.floor(Date.now() / 60000);
  if (cached?.epoch !== epoch) cached = { epoch, now: readClock(epoch) };
  return cached.now;
}
function subscribe(notify: () => void) {
  const timer = window.setInterval(notify, 15000);
  return () => window.clearInterval(timer);
}

/** San Francisco time, by the minute. null while rendering on the server. */
export const useNow = () => useSyncExternalStore(subscribe, snapshot, () => null);

export function formatTime(minute: number) {
  const total = minute % 1440;
  const hour = Math.floor(total / 60);
  const rest = total % 60;
  return `${hour % 12 || 12}${rest ? `:${String(rest).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
}

export type OpenState = { open: boolean; closesAt?: number; label: string };

export function openState(week: Week | undefined, now: Now | null): OpenState | null {
  if (!week || !now) return null;
  const yesterday = week[(now.day + 6) % 7].map(([from, to]) => [from - 1440, to - 1440]);
  const current = [...yesterday, ...week[now.day]].find(([from, to]) => now.minute >= from && now.minute < to);
  if (current) {
    if (current[1] - current[0] >= 1440) return { open: true, label: "Open 24 hours" };
    return { open: true, closesAt: current[1], label: `Open until ${formatTime(current[1])}` };
  }
  for (let ahead = 0; ahead < 8; ahead++) {
    const day = (now.day + ahead) % 7;
    const next = week[day].map(([from]) => from).filter((from) => ahead > 0 || from > now.minute).sort((a, b) => a - b)[0];
    if (next === undefined) continue;
    const when = ahead === 0 ? "" : ahead === 1 ? "tomorrow " : `${DAYS[day]} `;
    return { open: false, label: `Closed, opens ${when}${formatTime(next)}` };
  }
  return { open: false, label: "Closed" };
}

export const closesToday = (week: Week | undefined, now: Now | null) =>
  week && now ? Math.max(0, ...week[now.day].map(([, to]) => to)) : 0;
