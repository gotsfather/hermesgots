import { readFileSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

/**
 * The share page's build: `share.html` and nothing of the app's, built into `dist-share/` for the
 * share site (share.hermesgots.dev). It has no service worker, no Sentry and no sign-in, and its
 * Netlify rules are written into the build so the site needs no config of its own.
 *
 * `SHARE_API_ORIGIN` is the app site whose `share` function holds the sealed bytes; the share site
 * proxies `/api/share` to it, so the page's policy can allow connections to itself alone.
 */
const API = process.env.SHARE_API_ORIGIN ?? "https://app.hermesgots.dev"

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
      this.emitFile({
        type: "asset",
        fileName: "_redirects",
        source: [
          `/api/share  ${API}/.netlify/functions/share  200`,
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
          "/assets/*",
          "  Cache-Control: public, max-age=31536000, immutable",
          "",
        ].join("\n"),
      })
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
