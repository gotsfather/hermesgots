// The share page is built for share.hermesgots.dev from `vite.share.config.ts`, and it shows a
// stranger's data, so its build is held to what it promises: its own page and rules are there, its
// policy allows no other script or connection, and none of its chunks carries the app's storage, its
// keys or its sign-in — the import-graph test guards the source, this guards what was emitted.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const OUT = new URL("../dist-share/", import.meta.url).pathname
const fail = (message) => {
  console.error(`check-share-build: ${message}`)
  process.exit(1)
}

for (const file of ["share.html", "_headers", "_redirects", "favicon.png"])
  if (!existsSync(join(OUT, file))) fail(`dist-share/${file} is missing; run pnpm build:share`)

const headers = readFileSync(join(OUT, "_headers"), "utf8")
for (const rule of [
  "script-src 'self'",
  "connect-src 'self'",
  "default-src 'none'",
  "frame-ancestors 'none'",
])
  if (!headers.includes(rule)) fail(`the policy lacks ${rule}`)
if (!/Referrer-Policy: no-referrer/.test(headers)) fail("the page must send no referrer")

const redirects = readFileSync(join(OUT, "_redirects"), "utf8")
if (!/^\/api\/share\s+https:\/\/\S+\/\.netlify\/functions\/share\s+200$/m.test(redirects))
  fail("/api/share must proxy to the app site's share function")
if (!/^\/r\/\*\s+\/share\.html\s+200$/m.test(redirects)) fail("/r/* must serve share.html")

const html = readFileSync(join(OUT, "share.html"), "utf8")
if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) fail("share.html carries an inline script")

const FORBIDDEN = ["indexedDB", "Dexie", "netlify-identity", "/.netlify/identity", "gots-sync"]
const assets = join(OUT, "assets")
for (const name of readdirSync(assets).filter((n) => n.endsWith(".js"))) {
  const code = readFileSync(join(assets, name), "utf8")
  for (const word of FORBIDDEN) if (code.includes(word)) fail(`assets/${name} carries ${word}`)
}
console.log("check-share-build: ok")
