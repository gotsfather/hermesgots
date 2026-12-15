import { execSync } from "node:child_process"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

import pkg from "./package.json" with { type: "json" }

function commit() {
  // Netlify exposes the deployed commit; fall back to git locally.
  if (process.env.COMMIT_REF) return process.env.COMMIT_REF.slice(0, 7)
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
  } catch {
    return "dev"
  }
}

const version = `${pkg.version} · ${commit()}`

export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // The Android app ships its assets in the APK; a service worker would only serve stale ones.
      disable: mode === "native",
      registerType: "autoUpdate",
      // The same `/sw.js` today's app registers, so on the candidate site this worker replaces
      // today's rather than running beside it.
      filename: "sw.js",
      includeAssets: [
        "favicon.svg",
        "mark.svg",
        "favicon-48.png",
        "favicon-96.png",
        "apple-touch-icon.png",
      ],
      manifest: {
        name: "Gots",
        short_name: "Gots",
        description: "A playful companion app for your Hermes Agent.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Android's share sheet (Chrome, once installed) takes any file here; see share-sw.js.
        share_target: {
          action: "/share-target",
          method: "POST",
          enctype: "multipart/form-data",
          params: {
            title: "title",
            text: "text",
            url: "url",
            files: [
              {
                name: "media",
                accept: ["image/*", "video/*", "audio/*", "text/*", "application/*"],
              },
            ],
          },
        },
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        // Netlify Identity, the account functions and the sign-in page must always reach the network.
        navigateFallbackDenylist: [/^\/\.netlify\//, /^\/auth\//],
        // Shows the plugin's pushes and takes shares; see public/push-sw.js and share-sw.js.
        importScripts: ["push-sw.js", "share-sw.js"],
      },
    }),
  ],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
}))
