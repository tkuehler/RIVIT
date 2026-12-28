import { defineConfig } from "astro/config";

// Static output: deploys to any static host (Railway via `serve`, Vercel, Netlify, S3).
export default defineConfig({
  // TODO: set to the real domain once chosen (used for canonical URLs / sitemap).
  // site: "https://example.com",
  // Cold plates and rotors both have their own pages (Dec 28), so the roadmap page is gone.
  redirects: {
    "/roadmap": "/rotors",
  },
});
