import { defineConfig } from "astro/config";
import node from "@astrojs/node";

// Marketing pages are prerendered. Only /admin and /api/* run on the server
// (they set `prerender = false`), because they read and write the lead store.
export default defineConfig({
  // TODO: set to the real domain once chosen (used for canonical URLs / sitemap).
  // site: "https://example.com",
  adapter: node({ mode: "standalone", bodySizeLimit: 32 * 1024 }),
  // Rotors live on the roadmap page (v0.7); cold plates got their own page back (Dec 28).
  redirects: {
    "/rotors": "/roadmap#rotors",
  },
});
