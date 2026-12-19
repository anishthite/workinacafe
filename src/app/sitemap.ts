import type { MetadataRoute } from "next";

import { CAFES } from "@/lib/cafes";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteUrl }, ...CAFES.map(({ id }) => ({ url: `${siteUrl}/cafe/${id}` }))];
}
