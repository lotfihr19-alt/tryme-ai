// Builds the widget into a single self-contained, minified file:
//   apps/web/public/widget.js      served by the app at /widget.js (and mirrored to the CDN)
//   apps/web/public/v1/widget.js   version-pinned path
// TRYON_WIDGET_API_BASE sets the default API origin when the CDN is on another host.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(here, "package.json"), "utf8"));
const out = resolve(here, "../../apps/web/public");

const result = await build({
  entryPoints: [resolve(here, "src/index.ts")],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2019", "safari13"],
  write: false,
  legalComments: "none",
  define: {
    __TRYON_API_BASE__: JSON.stringify(process.env.TRYON_WIDGET_API_BASE ?? ""),
    __TRYON_VERSION__: JSON.stringify(pkg.version),
  },
  banner: { js: `/*! TRYON AI widget v${pkg.version} */` },
});
const code = result.outputFiles[0].text;
for (const file of [resolve(out, "widget.js"), resolve(out, "v1/widget.js")]) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, code);
}
console.log(`widget.js ${(code.length / 1024).toFixed(1)} KB -> ${out}`);
