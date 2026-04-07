import { definePreparserSetup } from '@slidev/types'

// Parse a single citation token like "@key" or "@key, p. 5"
function parseCiteToken(token: string): string | null {
  const trimmed = token.trim()
  const body = (trimmed.startsWith('@') ? trimmed.slice(1) : trimmed).trim()
  if (!body) return null

  const commaIdx = body.indexOf(',')
  if (commaIdx === -1)
    return `<Cite bref="${body}" />`

  const key = body.slice(0, commaIdx).trim()
  const supplement = body.slice(commaIdx + 1).trim()
  return `<Cite bref="${key}" supplement="${supplement}" />`
}

export default definePreparserSetup(() => {
  return [
    {
      // Transform [@key] / [@key, p.5] / [@k1; @k2] to <Cite> components.
      transformRawLines(lines) {
        // Match any [...] block containing at least one @
        const GROUP_RE = /\[([^\]]*@[^\]]*)\]/g
        for (let i = 0; i < lines.length; i++) {
          const l = lines[i]
          let lnew = l
          let match: RegExpExecArray | null
          GROUP_RE.lastIndex = 0

          while ((match = GROUP_RE.exec(l)) !== null) {
            const full = match[0]
            const interior = match[1]
            const components = interior.split(';').map(parseCiteToken).filter(Boolean)
            if (components.length > 0)
              lnew = lnew.replace(full, components.join(''))
          }

          if (lnew !== l) lines[i] = lnew
        }
      }
    },
  ]
})
