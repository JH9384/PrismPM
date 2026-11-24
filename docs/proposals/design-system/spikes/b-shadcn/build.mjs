// Spike B: the real shadcn/ui (new-york-v4, from the brand kit), React 19 and Radix, bundled by esbuild 0.25.5 and Tailwind 4.3.3.
import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"

const here = import.meta.dirname
const live = "C:/Users/pavel/Desktop/HOLOGRAM/forge-ui/studio/live-src"
const registry = path.join(here, "..", "..", "ext", "bk", "brand", "vendor", "shadcn-ui", "registry")
const esbuild = await import(pathToFileURL(path.join(live, "node_modules", "esbuild", "lib", "main.js")))
const resolveFile = (base) => [".tsx", ".ts", ".jsx", ".js"].map((e) => base + e).find((f) => fs.existsSync(f))
const alias = {
  name: "registry",
  setup(b) {
    b.onResolve({ filter: /^@\/(lib\/utils|ui\/)/ }, (a) => {
      const r = a.path.slice(2)
      return { path: resolveFile(r === "lib/utils" ? path.join(registry, "new-york-v4/lib/utils") : path.join(registry, "new-york-v4/ui", r.slice(3))) }
    })
  },
}
const t0 = performance.now()
const res = await esbuild.build({ entryPoints: [path.join(here, "src", "budget.jsx")], bundle: true, write: false, format: "iife", platform: "browser", target: "es2020", minify: true, jsx: "automatic", legalComments: "none", plugins: [alias], nodePaths: [path.join(live, "node_modules")], absWorkingDir: live, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error", metafile: true })
const t1 = performance.now()
const dist = path.join(here, "dist")
const work = path.join(here, ".work")
fs.mkdirSync(dist, { recursive: true })
fs.mkdirSync(work, { recursive: true })
fs.writeFileSync(path.join(dist, "app.js"), res.outputFiles[0].text)
const rel = (p) => path.relative(work, p).replace(/\\/g, "/")
const used = Object.keys(res.metafile.inputs).filter((p) => p.includes("new-york-v4")).map((p) => `@source "${rel(path.resolve(live, p))}";\n`).join("")
const tokens = fs.readFileSync(path.join(here, "..", "common", "tokens.css"), "utf8")
fs.writeFileSync(path.join(work, "entry.css"), `@import "${rel(path.join(live, "node_modules/tailwindcss/index.css"))}" source(none);\n@import "${rel(path.join(live, "node_modules/tw-animate-css/dist/tw-animate.css"))}";\n${used}@source "${rel(path.join(here, "src"))}";\n` + tokens + fs.readFileSync(path.join(live, "theme.css"), "utf8"))
execFileSync(process.execPath, [path.join(live, "node_modules", "@tailwindcss", "cli", "dist", "index.mjs"), "-i", path.join(work, "entry.css"), "-o", path.join(dist, "app.css"), "--minify"], { cwd: live, stdio: ["ignore", "ignore", "inherit"] })
const t2 = performance.now()
fs.writeFileSync(path.join(dist, "index.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Budget</title><link rel="stylesheet" href="app.css"><script defer src="app.js"></script></head><body class="bg-background text-foreground font-sans antialiased"><div id="root"></div></body></html>`)
const top = Object.values(res.metafile.outputs)[0].inputs
const by = {}
for (const [p, v] of Object.entries(top)) {
  const k = p.includes("react-dom") ? "react-dom" : /node_modules[\\/]react[\\/]/.test(p) ? "react" : /radix/.test(p) ? "radix" : p.includes("new-york-v4") ? "shadcn" : p.includes("tailwind-merge") ? "tailwind-merge" : /scheduler/.test(p) ? "scheduler" : "other"
  by[k] = (by[k] ?? 0) + v.bytesInOutput
}
console.log(JSON.stringify({ esbuildMs: Math.round(t1 - t0), tailwindMs: Math.round(t2 - t1), by }))
