/**
 * A reply cut at its diagrams: the stretches it shows as they are, and the closed ```mermaid fences
 * it holds, so the renderer can draw each fence's source where the fence stood (ADR 0146's rule,
 * drawn by app-next).
 *
 * Only a fence opening in the first column with an info string of exactly `mermaid`, and closing
 * again, is a diagram: one indented, inside a list item, quoted or inside another fence is an example
 * and stays text, and one whose closer has yet to arrive leaves its tail as text, so a reply still
 * streaming is drawn as the code it is until it finishes.
 *
 * The scan is app's (`app/src/lib/fences.ts` plus its mermaid policy), written here as one rule
 * because app-next draws one kind of fence: a second kind would split the scan back out.
 */

/** A part of a text drawn as it stands: the stretch itself, at the offset it starts at. */
export type TextPart = { kind: "text"; at: number; text: string }

/** A closed mermaid fence, at the offset its opener stands on. */
export type DiagramPart = { kind: "mermaid"; at: number; source: string }

export type MermaidPart = TextPart | DiagramPart

/** The info string a diagram's fence must say, exactly. */
const INFO = "mermaid"

/** A fence as a closer has to match it: the character it is made of, and how many of them. */
type Fence = { char: string; length: number }

/** The fence a line opens: up to three spaces of indent, which is what a closer is read with too. */
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/

const LIST_ITEM = /^( *)([*+-]|[0-9]{1,9}[.)])( +|$)/

const isBlank = (text: string) => /^[ \t]*$/.test(text)

const unixLine = (line: string) => (line.endsWith("\r") ? line.slice(0, -1) : line)

const unixLength = (line: string) => (line.endsWith("\r") ? line.length - 1 : line.length)

const unixLines = (text: string) => text.replace(/\r\n?/g, "\n")

function fenceOf(line: string) {
  const match = FENCE.exec(unixLine(line))
  if (!match) return null
  return { char: match[1][0], length: match[1].length, rest: match[2] }
}

/** Whether a line closes the fence opened as `fence`: the same character, no shorter, nothing after. */
function closes(line: string, fence: Fence) {
  const opener = fenceOf(line)
  return (
    !!opener && opener.char === fence.char && opener.length >= fence.length && isBlank(opener.rest)
  )
}

/**
 * A text's lines, and the offset each starts at. The offsets tile the string, so a part of a text is
 * a slice of it and a fence's body runs from the line after its opener to the line its closer stands
 * on. The line endings are kept: only the offsets can say where a part begins.
 */
function linesOf(content: string) {
  const lines = content.split("\n")
  const starts: number[] = []
  let offset = 0
  for (const line of lines) {
    starts.push(offset)
    offset += line.length + 1
  }
  return { lines, starts }
}

/** A marker's content starts 1 to 4 spaces after it; five or more leaves one space. */
function contentColumn(item: RegExpExecArray) {
  const spaces = item[3].length
  return item[1].length + item[2].length + (spaces > 4 ? 1 : Math.max(spaces, 1))
}

/** CommonMark strips up to the opener's indent from every line of the body. */
function deindent(text: string, spaces: number) {
  if (!spaces) return text
  return text.replace(new RegExp(`^ {0,${spaces}}`, "gm"), "")
}

export function mermaidParts(content: string): MermaidPart[] {
  // A text holding no marker is answered whole, without a line split.
  if (!content.includes(INFO)) return content ? [{ kind: "text", at: 0, text: content }] : []

  const { lines, starts } = linesOf(content)

  const parts: MermaidPart[] = []
  const items: number[] = []
  const insideItem = (indent: number) => {
    while (items.length && indent < items[items.length - 1]) items.pop()
    return items.length > 0
  }
  let textFrom = 0
  let plain: Fence | null = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (plain) {
      if (closes(line, plain)) plain = null
      continue
    }
    const listItem = LIST_ITEM.exec(line)
    if (listItem) {
      insideItem(listItem[1].length)
      items.push(contentColumn(listItem))
      continue
    }
    if (!line.trim()) continue
    const indent = line.length - line.trimStart().length
    const inItem = insideItem(indent)

    const fence = fenceOf(line)
    if (!fence) continue
    if (fence.rest !== INFO || indent !== 0 || inItem) {
      plain = { char: fence.char, length: fence.length }
      continue
    }

    let close = -1
    for (let j = i + 1; j < lines.length; j++) {
      if (closes(lines[j], fence)) {
        close = j
        break
      }
    }
    // Everything below an opener is its body, so a fence whose closer never came ends the scan: the
    // rest of the text is the tail a caller draws as it stands.
    if (close < 0) break

    const bodyStart = i + 1 < lines.length ? starts[i + 1] : content.length
    const body = content.slice(bodyStart, starts[close])
    const source = deindent(unixLines(body), indent).replace(/\n$/, "")

    if (starts[i] > textFrom)
      parts.push({ kind: "text", at: textFrom, text: content.slice(textFrom, starts[i]) })
    parts.push({ kind: "mermaid", at: starts[i], source })
    textFrom = starts[close] + unixLength(lines[close])
    i = close
  }

  if (textFrom < content.length)
    parts.push({ kind: "text", at: textFrom, text: content.slice(textFrom) })
  return parts
}
