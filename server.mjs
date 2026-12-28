/**
 * Production server: the built Astro app plus response compression, which the
 * Node adapter doesn't do itself (the 3D bundle is about 730 KB uncompressed).
 */
import { createServer } from "node:http";
import compression from "compression";

process.env.ASTRO_NODE_AUTOSTART = "disabled";
const { handler } = await import("./dist/server/entry.mjs");

const compress = compression();
const port = Number(process.env.PORT) || 3000;
createServer((req, res) => compress(req, res, () => handler(req, res))).listen(port, "0.0.0.0", () => {
  console.log(`RIVIT site listening on port ${port}`);
});
