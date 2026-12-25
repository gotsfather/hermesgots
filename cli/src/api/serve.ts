import { serve } from "@hono/node-server"
import { acquireServiceLock } from "../store/fs.ts"
import { lockPath } from "../store/paths.ts"
import { HostStore } from "../store/host-store.ts"
import { createApp } from "./app.ts"

export interface RunningServer {
  port: number
  hostname: "127.0.0.1"
  close(): Promise<void>
}

export async function startServer(options: {
  store: HostStore
  port?: number
}): Promise<RunningServer> {
  const releaseLock = await acquireServiceLock(lockPath(options.store.home))
  const app = createApp({ store: options.store })
  const port = options.port ?? 8765

  let httpServer: ReturnType<typeof serve>
  try {
    httpServer = await new Promise<ReturnType<typeof serve>>((resolve, reject) => {
      const server = serve(
        {
          fetch: app.fetch,
          hostname: "127.0.0.1",
          port,
        },
        () => resolve(server),
      )
      server.once("error", reject)
    })
  } catch (err) {
    await releaseLock()
    throw err
  }

  const address = httpServer.address()
  const actualPort = typeof address === "object" && address ? address.port : port
  let closed = false

  return {
    port: actualPort,
    hostname: "127.0.0.1",
    async close() {
      if (closed) return
      closed = true
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve())
      })
      await releaseLock()
    },
  }
}
