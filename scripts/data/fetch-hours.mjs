// Reads opening hours that cafés publish as schema.org data on their own sites.
// One request per site. Usage: node scripts/data/fetch-hours.mjs
import { readFile, writeFile } from "node:fs/promises";

const overture = JSON.parse(await readFile(".data/overture.json", "utf8"));
const osm = JSON.parse(await readFile(".data/osm.json", "utf8")).elements;
// Chain homepages describe the company, not the branch.
const SKIP = /facebook|instagram|yelp|google|doordash|grubhub|ubereats|toasttab|square\.site\/?$|starbucks|peets|dunkin|philz|bluebottle|linktr|tiktok/i;

const urls = new Set();
for (const row of overture) for (const url of row.websites ?? []) urls.add(url);
for (const { tags = {} } of osm) for (const key of ["website", "contact:website"]) if (tags[key]) urls.add(tags[key]);
const queue = [...urls].filter((url) => /^https?:/.test(url) && !SKIP.test(url));
const total = queue.length;
const found = {};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function* walk(node) {
  if (Array.isArray(node)) for (const item of node) yield* walk(item);
  else if (node && typeof node === "object") {
    yield node;
    for (const value of Object.values(node)) yield* walk(value);
  }
}

function minutes(time) {
  const match = /^T?(\d{1,2}):(\d{2})/.exec(time ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function readPlace(node) {
  const specs = [node.openingHoursSpecification].flat().filter(Boolean);
  const week = Array.from({ length: 7 }, () => []);
  for (const spec of specs) {
    if (spec.validFrom || spec.validThrough) continue;
    const opens = minutes(spec.opens);
    let closes = minutes(spec.closes);
    if (opens === null || closes === null || opens === closes) continue;
    if (closes < opens) closes += 1440;
    for (const day of [spec.dayOfWeek].flat()) {
      const index = DAYS.indexOf(String(day).split("/").pop());
      if (index >= 0 && !week[index].some(([start]) => start === opens)) week[index].push([opens, closes]);
    }
  }
  if (!week.some((day) => day.length)) return null;
  const address = [node.address].flat()[0];
  return { week, street: typeof address === "string" ? address : (address?.streetAddress ?? "") };
}

async function worker() {
  for (let url = queue.pop(); url; url = queue.pop()) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { "User-Agent": "Mozilla/5.0 (compatible; cafe-hours/1.0)" } });
      if (!response.ok) continue;
      const html = await response.text();
      const places = [];
      for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
        try {
          for (const node of walk(JSON.parse(json))) {
            const place = node.openingHoursSpecification && readPlace(node);
            if (place) places.push(place);
          }
        } catch {}
      }
      if (places.length) found[url] = places;
    } catch {}
  }
}

await Promise.all(Array.from({ length: 24 }, worker));
await writeFile(".data/hours.json", JSON.stringify(found));
console.log(`${Object.keys(found).length} of ${total} sites publish hours`);
