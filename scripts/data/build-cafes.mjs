// Merges OpenStreetMap, Overture Places, hours from café websites and the curated
// work notes into src/data/cafes.json. See docs/data.md.
// Usage: TZ=America/Los_Angeles node scripts/data/build-cafes.mjs
import { inspect } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import OpeningHours from "opening_hours";

if (process.env.TZ !== "America/Los_Angeles") throw new Error("Run with TZ=America/Los_Angeles");

inspect.defaultOptions.maxArrayLength = null;

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const osm = (await read(".data/osm.json")).elements;
const overture = await read(".data/overture.json");
const siteHours = await read(".data/hours.json");
const hoods = (await read(".data/neighborhoods.geojson")).features;
const registry = await read(".data/registry.json");
const inspections = await read(".data/inspections.json");
const workNotes = await read("scripts/data/work-notes.json");
const corrections = await read("scripts/data/corrections.json");
const badSites = new Set(corrections.badSites);

const HOOD_NAMES = {
  "Sunset/Parkside": "Sunset",
  "Oceanview/Merced/Ingleside": "Ingleside",
  "Lone Mountain/USF": "NoPa",
  "Financial District/South Beach": "Financial District",
  "Castro/Upper Market": "Castro",
  "Bayview Hunters Point": "Bayview",
  "Haight Ashbury": "Haight",
  "South of Market": "SoMa",
  Lakeshore: "Lake Merced",
  "West of Twin Peaks": "West Portal",
};

const fold = (text) =>
  text.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "");
const GENERIC = new Set("the a and of at cafe coffee caffe shop house bar co company roasters roastery roasting tea bakery sf san francisco inc llc kitchen restaurant espresso coffeehouse teas".split(" "));
const words = (name) => fold(name).replace(/\bbros\b/g, "brothers").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const key = (name) => words(name).filter((word) => !GENERIC.has(word));
const slug = (text) => fold(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function sameName(a, b) {
  const [x, y] = [key(a), key(b)];
  if (!x.length || !y.length) return words(a).join("") === words(b).join("");
  const [small, large] = x.length <= y.length ? [x, y] : [y, x];
  return small.every((word) => large.includes(word)) || x.join("") === y.join("");
}

const STREET = { street: "st", avenue: "ave", boulevard: "blvd", road: "rd", drive: "dr", place: "pl", plaza: "plz", court: "ct", terrace: "ter", lane: "ln", highway: "hwy", west: "w", south: "s", north: "n", east: "e" };
function street(address) {
  const tokens = fold(address ?? "").replace(/[.,#].*$/, "").split(/\s+/).filter(Boolean).map((word) => STREET[word] ?? word);
  const [number = "", first = "", second = ""] = tokens;
  return {
    number: /^\d+/.exec(number)?.[0] ?? "",
    name: first.replace(/^0+/, "") + (/^(w|s|n|e|the|la|new|van)$/.test(first) ? second : ""),
  };
}
function sameAddress(a, b) {
  const [x, y] = [street(a), street(b)];
  return Boolean(x.number && x.number === y.number && x.name === y.name);
}

function meters(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(a.lat * rad);
  return 6371000 * Math.hypot(x, (b.lat - a.lat) * rad);
}

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function neighborhood({ lng, lat }) {
  const hit = hoods.find(({ geometry }) =>
    geometry.coordinates.some(
      ([outer, ...holes]) => inRing([lng, lat], outer) && !holes.some((hole) => inRing([lng, lat], hole)),
    ),
  );
  const name = hit?.properties.nhood;
  return name ? (HOOD_NAMES[name] ?? name) : null;
}

// A plain week without public holidays, Sunday first.
const WEEK_START = new Date(2027, 2, 7);
const WEEK_END = new Date(2027, 2, 14);
function osmHours(value) {
  try {
    const hours = new OpeningHours(value, { lat: 37.77, lon: -122.42, address: { country_code: "us", state: "California" } });
    const week = Array.from({ length: 7 }, () => []);
    for (const [from, to, unknown] of hours.getOpenIntervals(WEEK_START, WEEK_END)) {
      if (unknown) return null;
      const opens = from.getHours() * 60 + from.getMinutes();
      const length = Math.round((to - from) / 60000);
      if (length >= 1440) return Array.from({ length: 7 }, () => [[0, 1440]]);
      week[from.getDay()].push([opens, opens + length]);
    }
    return week.some((day) => day.length) ? week : null;
  } catch {
    return null;
  }
}

function websiteHours(urls, address) {
  for (const url of urls) {
    const places = siteHours[url];
    if (!places) continue;
    const match =
      places.find((place) => sameAddress(place.street, address)) ??
      (places.length === 1 && !street(places[0].street).number ? places[0] : null);
    if (match) return match.week;
  }
  return null;
}

const cleanUrl = (url) => {
  try {
    const parsed = new URL(/^https?:/.test(url) ? url : `https://${url}`);
    for (const param of [...parsed.searchParams.keys()]) {
      if (/^(utm|y_source|fbclid)/.test(param)) parsed.searchParams.delete(param);
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
};
const OUTDOOR = /^(yes|sidewalk|patio|terrace|garden|parklet|street|veranda|roof|balcony)/;

const cafes = [];
for (const element of osm) {
  const tags = element.tags ?? {};
  if (!tags.name || tags["disused:amenity"] || tags["abandoned:amenity"] || tags.access === "private") continue;
  if (!/cafe|fast_food|restaurant/.test(tags.amenity ?? "") && tags.shop !== "coffee") continue;
  if (/bubble_tea/.test(tags.cuisine ?? "") && !/coffee/.test(tags.cuisine)) continue;
  cafes.push({
    name: (tags["name:en"] && !/[a-z]/i.test(tags.name) ? tags["name:en"] : tags.name).trim(),
    lng: element.lon ?? element.center.lon,
    lat: element.lat ?? element.center.lat,
    address: tags["addr:housenumber"] && tags["addr:street"] ? `${tags["addr:housenumber"]} ${tags["addr:street"]}` : "",
    osm: `${element.type}/${element.id}`,
    checked: (tags.check_date ?? element.timestamp ?? "").slice(0, 10),
    week: tags.opening_hours ? osmHours(tags.opening_hours) : null,
    urls: [tags.website, tags["contact:website"]].filter(Boolean),
    phone: tags.phone ?? tags["contact:phone"],
    wifi: /^(wlan|wifi|yes)$/.test(tags.internet_access ?? "") ? "works" : tags.internet_access === "no" ? "none" : undefined,
    outdoor: OUTDOOR.test(tags.outdoor_seating ?? "") ? true : tags.outdoor_seating === "no" ? false : undefined,
    accessible: tags.wheelchair === "yes" ? true : tags.wheelchair === "no" ? false : undefined,
    takeaway: tags.indoor_seating === "no" || tags.takeaway === "only",
  });
}

const stats = { osm: cafes.length, matched: 0, added: 0 };
const closed = new Set();
for (const row of overture) {
  if (!row.name) continue;
  const address = (row.addr ?? "").replace(/,.*$/, "").replace(/\s+/g, " ").trim();
  const near = cafes
    .map((cafe) => ({ cafe, distance: meters(cafe, row) }))
    .filter(
      ({ cafe, distance }) =>
        sameName(cafe.name, row.name) && (distance < 90 || (distance < 250 && sameAddress(cafe.address, address))),
    )
    .sort((a, b) => a.distance - b.distance)[0]?.cafe;
  const updated = (row.upd ?? []).map((date) => date?.slice(0, 10) ?? "").sort()[0] ?? "";

  if (row.status === "permanently_closed") {
    // Trust the closure unless someone mapped the café as open more recently.
    if (near?.osm && near.checked < "2026-03-01") closed.add(near);
    continue;
  }
  if (near) {
    stats.matched++;
    near.address ||= address;
    near.urls.push(...(row.websites ?? []));
    near.phone ??= row.phones?.[0];
    near.overture ??= row.id;
    continue;
  }
  if (row.status !== "open" || row.confidence < 0.9 || updated < "2024-01-01" || !address) continue;
  if (!/coffee|cafe/.test(row.cat ?? "") || /animal|internet/.test(row.cat)) continue;
  if (/boba|bubble tea|catering|\binc\b|\bllc\b|hospital|employee|student center|cafeteria|restaurant|vending/i.test(row.name)) continue;
  // "Café" in this dataset includes many restaurants, so the name has to say so.
  if (!/^coffee/.test(row.cat) && !/caf|coffee|espresso|roast/i.test(row.name)) continue;
  stats.added++;
  cafes.push({ name: row.name.trim(), lng: row.lng, lat: row.lat, address, overture: row.id, checked: updated, week: null, urls: row.websites ?? [], phone: row.phones?.[0] });
}

// One storefront, two records.
const unique = [];
for (const cafe of cafes) {
  if (closed.has(cafe)) continue;
  const twin = unique.find(
    (other) => sameName(other.name, cafe.name) && (meters(other, cafe) < 60 || sameAddress(other.address, cafe.address)),
  );
  if (!twin) {
    unique.push(cafe);
    continue;
  }
  twin.week ??= cafe.week;
  twin.urls.push(...cafe.urls);
  for (const field of ["wifi", "outdoor", "accessible", "phone", "osm"]) twin[field] ??= cafe[field];
}

// The city knows best. Health inspections (2024 on) show a café is trading, and
// the business registry shows when one ended.
const FOOD_PERMIT = /^(H24|H25|H26|H28|H29|H07|H87|H88|H03)/;
const addressKey = (address) => {
  const { number, name } = street(address);
  return number && name ? `${number} ${name}` : "";
};
const groupByAddress = (rows, addressOf) => {
  const groups = new Map();
  for (const row of rows) {
    const at = addressKey(addressOf(row));
    if (at) groups.set(at, [...(groups.get(at) ?? []), row]);
  }
  return groups;
};
const foodInspections = inspections.filter((row) => FOOD_PERMIT.test(row.permit_type) && row.last);
const inspectedAt = groupByAddress(foodInspections, (row) => row.street_address);
const registeredAt = groupByAddress(registry, (row) => row.addr);
const latest = (rows) => rows.map((row) => row.last.slice(0, 10)).sort().at(-1);

function cityStatus(cafe) {
  const at = addressKey(cafe.address);
  const inspected = latest((inspectedAt.get(at) ?? []).filter((row) => sameName(row.dba, cafe.name)));
  const records = (registeredAt.get(at) ?? []).filter((row) => sameName(row.name, cafe.name));
  const ended = records.length > 0 && records.every((row) => row.end) ? records.map((row) => row.end).sort().at(-1) : null;
  if (ended && !(inspected > ended)) return "closed";
  if (inspected || records.some((row) => !row.end)) return "open";
  return "unknown";
}

const titleCase = (text) =>
  text.toLowerCase().replace(/(^|[\s\-&(/])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase()).replace(/\b(Llc|Inc|The)\b\.?\s*$/i, "").replace(/(\s+|\s*#)\d{3,}$/, "").replace(/,? San Francisco$/, "").replace(/[\s,]+$/, "").replace(/\s+/g, " ").trim();
const tidyAddress = (text) => titleCase(text.replace(/\s+(ste|unit|bldg|#).*$/i, "")).replace(/ Ve$/, " Ave");
const isNoted = (cafe) => workNotes.some((note) => sameName(note.name, cafe.name) && (!cafe.address || sameAddress(note.address, cafe.address)));
const dropped = { cityClosed: [], unconfirmed: [], replaced: [] };
const streetType = (address) => /\b(st|ave|blvd|way|dr|pl|ct)\b/.exec(fold(address).split(/\s+/).map((word) => STREET[word] ?? word).join(" "))?.[1];
for (const cafe of [...unique]) {
  cafe.city = cityStatus(cafe);
  // "20th Ave" and "20th St" are miles apart; the city's records settle which.
  const at = addressKey(cafe.address);
  const official = [...(inspectedAt.get(at) ?? []).map((row) => [row.dba, row.street_address, row]), ...(registeredAt.get(at) ?? []).map((row) => [row.name, row.addr])].find(
    ([name, address]) => sameName(name, cafe.name) && streetType(address),
  );
  if (official && streetType(cafe.address) && streetType(official[1]) !== streetType(cafe.address)) {
    cafe.address = tidyAddress(official[1]);
    const spot = { lng: Number(official[2]?.longitude), lat: Number(official[2]?.latitude) };
    if (spot.lng && meters(cafe, spot) > 300) Object.assign(cafe, spot);
  }
  if (isNoted(cafe)) continue;
  const gone =
    cafe.city === "closed"
      ? "cityClosed"
      : cafe.city === "unknown" && (!cafe.osm || cafe.checked < "2022-01-01")
        ? "unconfirmed" // Nothing but an old listing says it exists.
        : null;
  if (!gone) continue;
  dropped[gone].push(`${cafe.name}, ${cafe.address}`);
  unique.splice(unique.indexOf(cafe), 1);
}

// Cafés the city inspected recently that neither map has.
const added = [];
for (const [at, rows] of inspectedAt) {
  const recent = rows.filter(
    (row) =>
      row.last >= "2025-06-01" &&
      /\bcaf[eé]\b|coffee|espresso|roaster/i.test(row.dba) &&
      !/^H87/.test(row.permit_type) &&
      !/cafeteria|employee|google|linkedin|plan check|cater|hospital|school|restaurant|bar & grill|hotel|hyatt|@|museum|floor|dim sum|caviar|olympic club/i.test(row.dba) &&
      !/floor|\bfl\b/i.test(row.street_address) &&
      Number(row.latitude),
  );
  for (const row of recent) {
    const spot = { lng: Number(row.longitude), lat: Number(row.latitude) };
    if (unique.some((cafe) => sameName(cafe.name, row.dba) && (addressKey(cafe.address) === at || meters(cafe, spot) < 120))) continue;
    for (const other of unique.filter((cafe) => addressKey(cafe.address) === at && cafe.city === "unknown" && !isNoted(cafe))) {
      dropped.replaced.push(`${other.name} -> ${row.dba}`);
      unique.splice(unique.indexOf(other), 1);
    }
    const cafe = { name: titleCase(row.dba), ...spot, address: tidyAddress(row.street_address), overture: at, checked: row.last.slice(0, 10), city: "open", week: null, urls: [] };
    added.push(`${cafe.name}, ${cafe.address}`);
    unique.push(cafe);
  }
}

// Spellings differ between sources: "Cafe Gonzales" and "Cafe Gonzalez".
function typos(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
for (let i = unique.length - 1; i > 0; i--) {
  const name = words(unique[i].name).join("");
  const twin = unique.slice(0, i).find((other) => {
    const otherName = words(other.name).join("");
    return addressKey(other.address) && addressKey(other.address) === addressKey(unique[i].address) && (typos(name, otherName) <= 2 || (name.length > 9 && name.slice(0, 9) === otherName.slice(0, 9)));
  });
  if (!twin) continue;
  twin.week ??= unique[i].week;
  twin.urls.push(...unique[i].urls);
  unique.splice(i, 1);
}

const unmatched = [];
for (const note of workNotes) {
  const named = unique.filter((cafe) => !cafe.note && sameName(cafe.name, note.name));
  const cafe =
    named.find((other) => sameAddress(other.address, note.address)) ??
    named.find((other) => !other.address || street(other.address).name === street(note.address).name);
  if (cafe) {
    cafe.note = note;
    continue;
  }
  const row = overture.find(
    (other) => other.status !== "permanently_closed" && sameName(other.name ?? "", note.name) && sameAddress(other.addr, note.address),
  );
  if (row) unique.push({ name: note.name, lng: row.lng, lat: row.lat, address: note.address, overture: row.id, checked: note.notes[0].date, week: null, urls: row.websites ?? [], phone: row.phones?.[0], note });
  else if (note.at) unique.push({ name: note.name, lng: note.at[0], lat: note.at[1], address: note.address, overture: note.name, checked: note.notes[0].date, week: null, urls: [], note });
  else unmatched.push(`${note.name}, ${note.address}`);
}

const taken = new Set();
function makeId(cafe, hood) {
  const base = slug(cafe.name) || "cafe";
  const options = [base, `${base}-${slug(cafe.address || hood)}`, `${base}-${(cafe.osm ?? cafe.overture).replace(/\W/g, "").slice(-6)}`];
  const id = options.find((option) => !taken.has(option));
  taken.add(id);
  return id;
}

const output = [];
for (const cafe of unique) {
  const hood = neighborhood(cafe);
  if (!hood) continue; // Outside the city line.
  const siteWeek = websiteHours(cafe.urls, cafe.address);
  const digits = (cafe.phone ?? "").split(/[;,]/)[0].replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  output.push({
    id: makeId(cafe, hood),
    name: cafe.name,
    hood,
    address: cafe.address.replace(/\bStreet\b/, "St").replace(/\bAvenue\b/, "Ave").replace(/\bBoulevard\b/, "Blvd").replace(/\s*[(;].*$/, ""),
    lng: Number(cafe.lng.toFixed(5)),
    lat: Number(cafe.lat.toFixed(5)),
    week: siteWeek ?? cafe.week ?? undefined,
    hoursFrom: siteWeek ? "website" : cafe.week ? "osm" : undefined,
    site: cafe.urls.map(cleanUrl).find((url) => url && !badSites.has(url)),
    phone: digits.length === 10 ? digits : undefined,
    wifi: cafe.note?.facts.wifi ?? cafe.wifi,
    outlets: cafe.note?.facts.outlets,
    noise: cafe.note?.facts.noise,
    outdoor: cafe.outdoor,
    accessible: cafe.accessible,
    takeaway: cafe.takeaway || undefined,
    work: cafe.note?.work || undefined,
    notes: cafe.note?.notes,
    osm: cafe.osm,
    seen: cafe.checked || undefined,
  });
}

// Checked by hand. Applied last, by id, so page addresses stay the same.
for (const { id, why, ...fields } of [...corrections.closed, ...corrections.fixes]) {
  const index = output.findIndex((cafe) => cafe.id === id);
  if (index < 0) console.warn("Correction matches no café:", id);
  else if (why) output.splice(index, 1);
  else {
    delete fields.source;
    Object.assign(output[index], fields);
  }
}
for (const cafe of output) if (!cafe.site) delete cafe.site;

output.sort((a, b) => a.id.localeCompare(b.id));
await writeFile("src/data/cafes.json", `[\n${output.map((cafe) => JSON.stringify(cafe)).join(",\n")}\n]\n`);

const count = (test) => output.filter(test).length;
console.log({ ...stats, closed: closed.size, total: output.length, hours: count((c) => c.week), wifi: count((c) => c.wifi), outdoor: count((c) => c.outdoor), notes: count((c) => c.notes), site: count((c) => c.site), noAddress: count((c) => !c.address) });
console.log({ cityClosed: dropped.cityClosed.length, unconfirmed: dropped.unconfirmed.length, replaced: dropped.replaced.length, fromInspections: added.length, byCity: unique.reduce((sum, cafe) => ({ ...sum, [cafe.city]: (sum[cafe.city] ?? 0) + 1 }), {}) });
if (process.argv.includes("--verbose")) console.log({ ...dropped, added, unknown: unique.filter((cafe) => cafe.city === "unknown").map((cafe) => `${cafe.name}, ${cafe.address}, ${cafe.checked}`) });
console.log("Work notes with no match:", unmatched);
