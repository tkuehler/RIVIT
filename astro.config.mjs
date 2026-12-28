import { defineConfig } from "astro/config";

// Static output: deploys to any static host (Railway via `serve`, Vercel, Netlify, S3).
export default defineConfig({
  // TODO: set to the real domain once chosen (used for canonical URLs / sitemap).
  // site: "https://example.com",
  // Rotors live on the roadmap page (v0.7); cold plates got their own page back (Dec 28).
  redirects: {
    "/rotors": "/roadmap#rotors",
  },
});
