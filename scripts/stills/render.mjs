// Re-render public/images/rotors/*.jpg and public/images/valves/*.jpg (the pm-*.jpg files are photos).
// Needs Playwright with Chromium: node scripts/stills/render.mjs [rotors|valves]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const server = await createServer({ root, configFile: false, server: { port: 4399 }, logLevel: "warn" });
await server.listen();
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error(e.message));
await page.goto("http://localhost:4399/scripts/stills/index.html");
await page.waitForFunction("window.stills", null, { timeout: 60000 });
for (const [name, url] of Object.entries(await page.evaluate((set) => window.stills(set), process.argv[2]))) {
  writeFileSync(`${root}public/images/${name}.jpg`, Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
await server.close();
