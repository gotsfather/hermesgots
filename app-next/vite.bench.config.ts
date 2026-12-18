import base from "./vite.config"
import { fileURLToPath } from "node:url"

// Build only the motion bench fixture. `--mode native` keeps the PWA service worker out, so a run
// measures the current build rather than a worker serving a previous one.
export default async (env: { mode: string; command: string }) => {
  const cfg = typeof base === "function" ? await base(env as never) : base
  const rollupOptions = { ...(cfg.build?.rollupOptions ?? {}) }
  return {
    ...cfg,
    build: {
      ...cfg.build,
      outDir: "bench/motion/dist",
      emptyOutDir: true,
      rollupOptions: {
        ...rollupOptions,
        input: { motion: fileURLToPath(new URL("./bench/motion.html", import.meta.url)) },
      },
      rolldownOptions: {
        input: { motion: fileURLToPath(new URL("./bench/motion.html", import.meta.url)) },
      },
    },
  }
}
