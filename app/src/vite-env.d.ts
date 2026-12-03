/// <reference types="vite/client" />

/** `<package version> · <short commit>`, baked in at build time. */
declare const __APP_VERSION__: string
declare const __BUILD_TIME__: string

interface ImportMetaEnv {
  readonly VITE_SITE_URL?: string
  readonly VITE_FIREBASE?: string
  /** The share site a mission's link opens on; `https://share.hermesgots.dev` where unset. */
  readonly VITE_SHARE_URL?: string
  /** The share site an unpublished deploy links to (the `SHARE_CANDIDATE_URL` repository variable). */
  readonly VITE_SHARE_CANDIDATE_URL?: string
}
