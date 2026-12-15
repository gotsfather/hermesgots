import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { ThemeProvider } from "next-themes"
import { BrowserRouter } from "react-router"
import { Toaster } from "sonner"

import App from "@/App"
import { LOCAL_PREFIX } from "@/lib/local"
import "@/index.css"
import { startSync } from "@/lib/sync"

void startSync()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      // Today's app keeps its theme under `theme` on the same origin; this one keeps its own.
      storageKey={`${LOCAL_PREFIX}theme`}
      // The provider's anti-flash script only runs when server-rendered; as a data block React
      // doesn't warn about it.
      scriptProps={{ type: "application/json" }}
    >
      <BrowserRouter>
        <App />
      </BrowserRouter>
      <Toaster position="bottom-center" />
    </ThemeProvider>
  </StrictMode>,
)
