import { Route, Routes } from "react-router"

/** The new app's mark, alone, until sign-in (milestone 1) takes this screen. */
function Mark() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background">
      <img src="/mark.svg" alt="Gots" width={96} height={96} className="size-24" />
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Mark />} />
    </Routes>
  )
}
