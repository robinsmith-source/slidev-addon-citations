import { definePreparserSetup } from '@slidev/types'
const CITE_GROUP_RE = /\[([^\]]*@[^\]]*)\]/g

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// Parse a single citation token like "@key" or "@key, p. 5"
function parseCiteToken(token: string): string | null {
  const trimmed = token.trim()
  const body = (trimmed.startsWith('@') ? trimmed.slice(1) : trimmed).trim()
  if (!body) return null

  const commaIdx = body.indexOf(',')
  if (commaIdx === -1) {
    const key = escapeAttr(body)
    return key ? `<Cite bref="${key}" />` : null
  }

  const key = body.slice(0, commaIdx).trim()
  const supplement = body.slice(commaIdx + 1).trim()
  if (!key) return null
  return `<Cite bref="${escapeAttr(key)}" supplement="${escapeAttr(supplement)}" />`
}

export default definePreparserSetup(() => {
  return [
    {
      // Transform [@key] / [@key, p.5] / [@k1; @k2] to <Cite> components.
      transformRawLines(lines) {
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]
          const lineNew = line.replace(CITE_GROUP_RE, (_full, interior: string) => {
            const components = interior.split(';').map(parseCiteToken).filter(Boolean)
            return components.length > 0 ? components.join('') : `[${interior}]`
          })

          if (lineNew !== line) lines[i] = lineNew
        }
      }
    },
  ]
})
