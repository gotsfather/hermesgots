import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

import { SHARE_PREVIEWS } from "./share-previews/previews.mjs"

/**
 * The share page's build: `share.html` and nothing of the app's, built into `dist-share/` for the
 * share site (share.hermesgots.dev). It has no service worker, no Sentry and no sign-in, and its
 * Netlify rules are written into the build so the site needs no config of its own.
 *
 * `SHARE_API_ORIGIN` is the app site whose `share` function holds the sealed bytes; the share site
 * proxies `/api/share` to it, so the page's policy can allow connections to itself alone.
 */
const API = process.env.SHARE_API_ORIGIN ?? "https://app.hermesgots.dev"

/** The share site's own address, which a preview's picture is named by: a crawler wants it whole. */
const SITE = (process.env.SHARE_SITE_URL ?? "https://share.hermesgots.dev").replace(/\/+$/, "")

/** The types a link's path can name, each with a page of its own whose preview says what it is. */
const TYPES = Object.keys(SHARE_PREVIEWS).filter((type) => type !== "research")

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

/**
 * The page's head with one type's preview in it: its title, description and Open Graph card. The
 * content behind a link is sealed, so a crawler sees the type its path names and nothing more.
 */
export function withPreview(html: string, type: keyof typeof SHARE_PREVIEWS) {
  const preview = SHARE_PREVIEWS[type]
  const title = escape(preview.title)
  const description = escape(preview.description)
  const tags = [
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Gots" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${SITE}/previews/${type}.jpg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${title}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ")
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta name="description" content="[^"]*" \/>/,
      `<meta name="description" content="${description}" />\n    ${tags}`,
    )
}

/** The page's policy: its own scripts and styles, Commons's pictures, and nothing else. */
export const SHARE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://upload.wikimedia.org",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ")

function netlifyRules(): Plugin {
  return {
    name: "gots:share-netlify-rules",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "favicon.png",
        source: readFileSync(path.resolve(import.meta.dirname, "public/favicon.png")),
      })
      for (const type of Object.keys(SHARE_PREVIEWS))
        this.emitFile({
          type: "asset",
          fileName: `previews/${type}.jpg`,
          source: readFileSync(path.resolve(import.meta.dirname, `share-previews/${type}.jpg`)),
        })
      this.emitFile({
        type: "asset",
        fileName: "_redirects",
        source: [
          `/api/share  ${API}/.netlify/functions/share  200`,
          ...TYPES.map((type) => `/r/${type}/*  /${type}.html  200`),
          "/r/*  /share.html  200",
          "/  https://hermesgots.dev  302",
          "",
        ].join("\n"),
      })
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: [
          "/*",
          `  Content-Security-Policy: ${SHARE_CSP}`,
          "  Referrer-Policy: no-referrer",
          "  X-Content-Type-Options: nosniff",
          "  X-Robots-Tag: noindex, nofollow",
          "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
          "/previews/*",
          "  Cache-Control: public, max-age=86400",
          "/assets/*",
          "  Cache-Control: public, max-age=31536000, immutable",
          "",
        ].join("\n"),
      })
    },
    writeBundle(options) {
      const dir = options.dir ?? "dist-share"
      const page = readFileSync(path.join(dir, "share.html"), "utf8")
      writeFileSync(path.join(dir, "share.html"), withPreview(page, "research"))
      for (const type of TYPES)
        writeFileSync(
          path.join(dir, `${type}.html`),
          withPreview(page, type as keyof typeof SHARE_PREVIEWS),
        )
    },
  }
}

export default defineConfig({
  publicDir: false,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  build: {
    outDir: "dist-share",
    emptyOutDir: true,
    rolldownOptions: { input: path.resolve(import.meta.dirname, "share.html") },
  },
  plugins: [react(), tailwindcss(), netlifyRules()],
})
