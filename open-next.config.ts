import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import staticAssetsCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache';

// Both pages are built once and never revalidated; live data is fetched by the browser.
export default defineCloudflareConfig({ incrementalCache: staticAssetsCache });
