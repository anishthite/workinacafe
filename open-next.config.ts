import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Pages and link previews rendered at build time are served as files.
const config = {
  ...defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache }),
  // "npm run build" runs OpenNext, so OpenNext has to call Next.js directly.
  buildCommand: "npx next build",
};

export default config;
