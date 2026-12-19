import data from "@/data/cafes.json";

export const ANSWERS = {
  wifi: { label: "Wi-Fi", options: { none: "None", slow: "Slow", works: "Works", fast: "Fast" } },
  outlets: { label: "Outlets", options: { none: "None", few: "A few", many: "Plenty" } },
  noise: { label: "Noise", options: { quiet: "Quiet", moderate: "Some chatter", loud: "Loud" } },
  calls: { label: "Calls", options: { fine: "Fine", brief: "Keep it short", no: "Not here" } },
  laptops: { label: "Laptops", options: { welcome: "Welcome", limited: "Time limits", no: "Not allowed" } },
} as const;

export type Question = keyof typeof ANSWERS;
export const QUESTIONS = Object.keys(ANSWERS) as Question[];
export type Answers = { [K in Question]?: keyof (typeof ANSWERS)[K]["options"] };

/** Sunday first. Minutes after midnight; a closing time past 1440 runs into the next day. */
export type Week = [number, number][][];

export type Cafe = {
  id: string;
  name: string;
  hood: string;
  address: string;
  lng: number;
  lat: number;
  week?: Week;
  hoursFrom?: "website" | "guide" | "osm";
  site?: string;
  phone?: string;
  outdoor?: boolean;
  accessible?: boolean;
  takeaway?: boolean;
  /** Recommended for working by a published guide. */
  work?: boolean;
  notes?: { text: string; source: string; url: string; date: string }[];
  osm?: string;
  added?: boolean;
} & Answers;

export type CheckSummary = Answers & { count: number; last: number; notes: { text: string; at: number }[] };

export type Community = {
  cafes: Cafe[];
  closed: string[];
  checks: Record<string, CheckSummary>;
};

export const CAFES = data as unknown as Cafe[];
const BY_ID = new Map(CAFES.map((cafe) => [cafe.id, cafe]));

export const findCafe = (id: string) => BY_ID.get(id);

export function isAnswer(question: Question, value: unknown): value is string {
  return typeof value === "string" && Object.hasOwn(ANSWERS[question].options, value);
}

export function answerLabel(question: Question, value: string) {
  return (ANSWERS[question].options as Record<string, string>)[value];
}

/** Straight-line miles. */
export function miles(a: { lng: number; lat: number }, b: { lng: number; lat: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return 3958.8 * Math.hypot(x, (b.lat - a.lat) * rad);
}

export type FilterId = "open" | "work" | "wifi" | "outlets" | "quiet" | "outdoor" | "late";

export const FILTERS: { id: FilterId; label: string }[] = [
  { id: "open", label: "Open now" },
  { id: "work", label: "Good for work" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "outlets", label: "Outlets" },
  { id: "quiet", label: "Quiet" },
  { id: "late", label: "Open past 8" },
  { id: "outdoor", label: "Outdoor seats" },
];

/** How well a café suits working, from what is actually known about it. */
export function workScore(cafe: Cafe, checks = 0) {
  let score = cafe.work ? 40 : 0;
  score += Math.min(checks, 5) * 4;
  if (cafe.wifi === "fast") score += 14;
  if (cafe.wifi === "works") score += 10;
  if (cafe.wifi === "none") score -= 15;
  if (cafe.outlets === "many") score += 12;
  if (cafe.outlets === "few") score += 5;
  if (cafe.outlets === "none") score -= 4;
  if (cafe.noise === "quiet") score += 6;
  if (cafe.laptops === "welcome") score += 8;
  if (cafe.laptops === "no") score -= 60;
  if (cafe.outdoor) score += 1;
  if (cafe.week) score += 3;
  if (cafe.takeaway) score -= 20;
  return score;
}
