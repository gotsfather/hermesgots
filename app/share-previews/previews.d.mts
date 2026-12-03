export interface SharePreview {
  title: string
  description: string
  heading: string
  line: string
  bot: string
}

export declare const SHARE_PREVIEWS: Record<
  "learn" | "compare" | "verify" | "literature" | "visit" | "research",
  SharePreview
>
