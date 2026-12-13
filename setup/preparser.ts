import { definePreparserSetup } from '@slidev/types'

// Pandoc-style citation group: "[@key]", "[@key, p. 5]", "[@k1; @k2, ch. 2]".
// Every ';'-separated token must start with '@' and the key must be a valid
// citation key, otherwise the brackets are left untouched (e.g. "[me@mail.com]").
// A group directly followed by "(" or "[" is a Markdown link and is skipped too.
const CITE_GROUP_RE = /(?<!\\)\[(\s*@[^\]\n]*)\](?![([])/g
const CITE_KEY_RE   = /^[\w:.#$%&\-+?<>~/]+$/
const FENCE_RE      = /^\s{0,3}(`{3,}|~{3,})/

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{\{/g, '&#123;&#123;')  // avoid Vue interpolation in attributes
}

// Parse a single citation token like "@key" or "@key, p. 5"
function parseCiteToken(token: string): string | null {
  const trimmed = token.trim()
  if (!trimmed.startsWith('@')) return null
  const body = trimmed.slice(1)

  const commaIdx = body.indexOf(',')
  const key = (commaIdx === -1 ? body : body.slice(0, commaIdx)).trim()
  if (!key || !CITE_KEY_RE.test(key)) return null

  const supplement = commaIdx === -1 ? '' : body.slice(commaIdx + 1).trim()
  return supplement
    ? `<Cite bref="${escapeAttr(key)}" supplement="${escapeAttr(supplement)}" />`
    : `<Cite bref="${escapeAttr(key)}" />`
}

function transformGroups(text: string): string {
  return text.replace(CITE_GROUP_RE, (full, interior: string) => {
    const parts = interior.split(';').map(parseCiteToken)
    return parts.length > 0 && parts.every(Boolean) ? parts.join('') : full
  })
}

// True if the character at `pos` is preceded by an odd number of backslashes.
function isEscaped(text: string, pos: number): boolean {
  let k = 0
  while (pos - k - 1 >= 0 && text[pos - k - 1] === '\\') k++
  return k % 2 === 1
}

// Lines that start a new Markdown block and therefore end a paragraph
// (and any inline code span in it): blank lines, fences, headings,
// thematic breaks / slide separators, block quotes, lists, HTML blocks.
const BLOCK_START_RE = /^\s*$|^\s{0,3}(`{3,}|~{3,}|#{1,6}(\s|$)|([-*_])(\s*\3){2,}\s*$|>|[-+*]\s|\d{1,9}[.)]\s|<)/

// Length of the backtick run starting at `pos`.
function runLength(text: string, pos: number): number {
  let n = 0
  while (text[pos + n] === '`') n++
  return n
}

// Index of the next backtick run of exactly `n` backticks at or after `from`, or -1.
function findClosingRun(text: string, from: number, n: number): number {
  for (let j = from; j < text.length;) {
    if (text[j] !== '`') { j++; continue }
    const m = runLength(text, j)
    if (m === n) return j
    j += m
  }
  return -1
}

// Transform citations in one line while leaving inline code spans untouched.
// Markdown code spans may continue on later lines of the same paragraph:
// `state.openRun` carries the backtick count of such an unclosed span, and
// `closesLater(n)` tells whether a run of n backticks closes further down
// (otherwise the backticks are literal text).
function transformLine(line: string, state: { openRun: number }, closesLater: (n: number) => boolean): string {
  let out = ''
  let i = 0
  if (state.openRun) {
    const close = findClosingRun(line, 0, state.openRun)
    if (close === -1) return line  // whole line is inside the code span
    i = close + state.openRun
    out = line.slice(0, i)
    state.openRun = 0
  }
  while (i < line.length) {
    const tick = line.indexOf('`', i)
    if (tick === -1) { out += transformGroups(line.slice(i)); break }
    out += transformGroups(line.slice(i, tick))
    if (isEscaped(line, tick)) {  // "\`" is a literal backtick, not a code span
      out += '`'
      i = tick + 1
      continue
    }
    const n = runLength(line, tick)
    const close = findClosingRun(line, tick + n, n)
    if (close !== -1) {
      out += line.slice(tick, close + n)
      i = close + n
    } else if (closesLater(n)) {
      state.openRun = n
      out += line.slice(tick)
      break
    } else {
      out += line.slice(tick, tick + n)  // unmatched backticks are literal
      i = tick + n
    }
  }
  return out
}

// Does a run of exactly n backticks appear later in the current paragraph
// (before the next block boundary)?
function spanClosesInParagraph(lines: string[], from: number, n: number): boolean {
  for (let k = from; k < lines.length && !BLOCK_START_RE.test(lines[k]); k++)
    if (findClosingRun(lines[k], 0, n) !== -1) return true
  return false
}

export default definePreparserSetup(() => {
  return [
    {
      // Transform [@key] / [@key, p.5] / [@k1; @k2] to <Cite> components,
      // skipping fenced code blocks and inline code.
      transformRawLines(lines) {
        let fence: string | null = null
        const state = { openRun: 0 }
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]
          const m = line.match(FENCE_RE)
          if (fence) {
            // A closing fence may only be followed by whitespace
            if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !line.slice(m[0].length).trim()) fence = null
            continue
          }
          // A new block (blank line, fence, heading, …) ends any open code span
          if (BLOCK_START_RE.test(line)) state.openRun = 0
          if (line.trim() === '') continue
          if (m) { fence = m[1]; continue }
          const lineNew = transformLine(line, state, n => spanClosesInParagraph(lines, i + 1, n))
          if (lineNew !== line) lines[i] = lineNew
        }
      },
    },
  ]
})
