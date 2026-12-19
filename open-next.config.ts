import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Pages and link previews rendered at build time are served as files.
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
