import type { ComponentProps } from "react"
import rehypeRaw from "rehype-raw"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"

import MarkdownRenderer from "@/components/chat/markdown-renderer"

/**
 * What raw HTML in a message may draw: the schema GitHub sanitizes with, plus `mark`, and a
 * `data:` source for an image so an agent's inline one survives. Scripts, styles, frames, event
 * handlers and the rest never reach the page. The ids are prefixed by `remark-rehype` per message,
 * so the sanitizer's own prefix is switched off rather than adding a second.
 */
const SCHEMA = {
  ...defaultSchema,
  clobberPrefix: "",
  tagNames: [...(defaultSchema.tagNames ?? []), "mark"],
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src ?? []), "data"],
  },
}

const REHYPE = [rehypeRaw, [rehypeSanitize, SCHEMA]] as ComponentProps<
  typeof MarkdownRenderer
>["rehype"]

/**
 * The renderer for a block that holds raw HTML, in a chunk of its own: the HTML parser is more than
 * the rest of the renderer together, and most replies never carry a tag.
 */
export default function MarkdownRendererHtml(
  props: Omit<ComponentProps<typeof MarkdownRenderer>, "rehype">,
) {
  return <MarkdownRenderer {...props} rehype={REHYPE} />
}
