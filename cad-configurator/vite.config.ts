import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build` -> dist/index.html, one self-contained file (JS + CSS inlined)
// so the prototype can be previewed anywhere without a server.
export default defineConfig({
  plugins: [viteSingleFile()],
  server: { fs: { allow: [".."] } },
});
