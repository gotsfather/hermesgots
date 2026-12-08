import { useMemo, type ComponentProps } from "react"
import rehypeRaw from "rehype-raw"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"

import MarkdownRenderer from "@/components/chat/markdown-renderer"
import { KEPT_TAGS } from "@/lib/markdown-html"

/**
 * What raw HTML in a message may draw: GitHub's sanitize schema over the tags in `KEPT_TAGS`, and
 * a `data:` source for an image so an agent's inline one survives. Scripts, styles, frames and
 * event handlers never reach the page. Ids are the one attribute made per message: the footnotes'
 * carry the message's prefix (`remark-rehype` writes it), so an id is kept only where it starts
 * with that prefix, and an `id` or `name` a message wrote itself is dropped — it could collide with
 * another message's, or with the app's own.
 */
function schemaFor(prefix: string) {
  const everywhere = (defaultSchema.attributes?.["*"] ?? []).filter(
    (name) => name !== "id" && name !== "name",
  )
  return {
    ...defaultSchema,
    clobberPrefix: "",
    tagNames: KEPT_TAGS,
    attributes: {
      ...defaultSchema.attributes,
      "*": [...everywhere, ["id", new RegExp(`^${prefix}`)]],
    },
    protocols: {
      ...defaultSchema.protocols,
      src: [...(defaultSchema.protocols?.src ?? []), "data"],
    },
  } as typeof defaultSchema
}

/**
 * The renderer for a block that holds raw HTML, in a chunk of its own: the HTML parser is more than
 * the rest of the renderer together, and most replies never carry a tag.
 */
export default function MarkdownRendererHtml(
  props: Omit<ComponentProps<typeof MarkdownRenderer>, "rehype">,
) {
  const rehype = useMemo(
    () =>
      [rehypeRaw, [rehypeSanitize, schemaFor(props.prefix)]] as ComponentProps<
        typeof MarkdownRenderer
      >["rehype"],
    [props.prefix],
  )
  return <MarkdownRenderer {...props} rehype={rehype} />
}
