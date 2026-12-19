// Downloads the open data that build-cafes.mjs merges into .data/.
// Overture Maps comes from overture.sql. Usage: node scripts/data/download.mjs
import { mkdir, writeFile } from "node:fs/promises";

const HEADERS = { "User-Agent": "cafe-map-import/1.0" };
const CITY = "https://data.sf.gov/resource";
const BOX = "(37.703,-122.517,37.812,-122.355)";

async function get(url, options) {
  const response = await fetch(url, { headers: HEADERS, ...options });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.json();
}
const save = async (name, data) => {
  await writeFile(`.data/${name}`, JSON.stringify(data));
  console.log(name, data.length ?? data.elements?.length ?? data.features?.length);
};
await mkdir(".data", { recursive: true });

const query = `[out:json][timeout:120];(nwr["amenity"="cafe"]${BOX};nwr["shop"="coffee"]${BOX};nwr["cuisine"~"coffee_shop"]${BOX};);out center tags meta;`;
await save("osm.json", await get("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }) }));

await save("neighborhoods.geojson", await get(`${CITY}/j2bu-swwd.geojson`));

const inspections = new URLSearchParams({
  $limit: "50000",
  $select: "dba,street_address,permit_type,latitude,longitude,max(inspection_date) as last",
  $group: "dba,street_address,permit_type,latitude,longitude",
});
await save("inspections.json", await get(`${CITY}/tvy3-wexg.json?${inspections}`));

const registry = [];
for (let offset = 0; ; offset += 40000) {
  const page = new URLSearchParams({
    $limit: "40000",
    $offset: String(offset),
    $order: "uniqueid",
    $select: "dba_name,full_business_address,location_end_date,dba_end_date",
    $where: "city='San Francisco' and (location_end_date is null or location_end_date > '2016-01-01')",
  });
  const rows = await get(`${CITY}/g8m3-pdis.json?${page}`);
  for (const row of rows) {
    if (!row.dba_name || !row.full_business_address) continue;
    const end = [row.location_end_date, row.dba_end_date].filter(Boolean).sort()[0]?.slice(0, 10);
    registry.push({ name: row.dba_name, addr: row.full_business_address, end });
  }
  if (rows.length < 40000) break;
}
await save("registry.json", registry);
