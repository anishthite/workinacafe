# Café data

`src/data/cafes.json` is generated. Don't edit it by hand.

| Source | Used for | License |
| --- | --- | --- |
| OpenStreetMap | Cafés, hours, Wi-Fi, outdoor seats, wheelchair access | ODbL, credit required |
| Overture Maps Places | More cafés, websites, phone numbers, closures | CDLA Permissive 2.0 and others, see their attribution page |
| DataSF health inspections (2024 on) | Proof a café is trading, and cafés the maps miss | Public domain |
| DataSF registered businesses | Cafés that closed | Public domain |
| DataSF analysis neighborhoods | Neighborhood names | Public domain |
| Café websites | Opening hours, when published as schema.org data | Facts only |
| Published guides | Short notes in our own words, each with a link and date | Facts only |
| `scripts/data/corrections.json` | Closures, addresses, hours and bad links checked by hand, each closure and fix with its reason or source | Ours |

## What gets in

1. Every named OpenStreetMap café is a candidate. So is every Overture café that is marked open with high confidence.
2. A café is dropped when the city's registry says the business ended there and no later inspection says otherwise.
3. A café no city record mentions is dropped if it comes only from Overture, or if its OpenStreetMap entry hasn't been touched since 2021.
4. Cafés the city inspected since June 2025 are added when neither map has them.
5. Cafés in `scripts/data/work-notes.json` always stay.
6. `scripts/data/corrections.json` is applied last and wins over everything above. Cafés let their domains lapse and gambling pages take them over, so recheck the website links after a refresh.

Wi-Fi, outlets and noise are only filled in when a source says so. Most cafés don't have them yet, and the site says that.

## Refresh it

```bash
node scripts/data/download.mjs
duckdb < scripts/data/overture.sql   # update the release date inside first
node scripts/data/fetch-hours.mjs
npm run data -- --verbose            # prints what was added and dropped
```

Ids come from the name and address, so check the diff for changed ids before publishing: they are the page addresses, and visitors' checks are stored against them.
