import { createContext } from "react"

/** Set by a menu around its rows, so each `SheetRow` is a `menuitem` without saying so itself. */
export const InMenu = createContext(false)
