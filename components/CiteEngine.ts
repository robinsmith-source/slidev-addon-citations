import { ref } from 'vue'
import { Cite as Citejs, plugins } from '@citation-js/core'
import '@citation-js/plugin-bibtex'
import '@citation-js/plugin-csl'
import '@citation-js/plugin-doi'
import sliconfig from '#slidev/configs'

export type CitationForm = 'normal' | 'prose' | 'full' | 'author' | 'year' | 'ref'

export interface BiblioConfig {
  template:          string
  locale:            string
  numerical_ref:     boolean
  tooltips:          boolean
  footnotes:         string | boolean
  item_per_page:     number | undefined
  show_id:           boolean | undefined
  csl_template_file: string | undefined
  csl_locales_file:  string | undefined
  csl_style_url:     string | undefined
  debug:             boolean
  filename?:         string | string[]
}

export interface BibProp {
  pages:      number[]
  idx:        number
  id?:        string
  cite_id?:   string
  full_bib?:  string
  short_bib?: string
}

export interface BibOther {
  id:        string
  cite_id:   string
  full_bib:  string
  short_bib: string
}

const UNKNOWN_ORDER = 1e30
const CSL_REPO = 'https://raw.githubusercontent.com/citation-style-language/styles/master/'
// Matches numeric in-text citations: "[1]", "(1)", "1", "[1, 2]", "[1–3]"
const NUMERIC_CITE_RE = /^[[(]?\d+(?:\s*[,–-]\s*\d+)*[\])]?$/

// Resolve files in public/biblio against Vite's base URL so loading works
// with a custom --base and from nested routes such as /presenter/3.
function publicUrl(file: string): string {
  const base = (import.meta as any).env?.BASE_URL ?? '/'
  return base.replace(/\/?$/, '/') + 'biblio/' + file.replace(/^\/+/, '')
}

interface Register {
  get(name: string): string | undefined
  add(name: string, value: string): void
  has?(name: string): boolean
}

// citation-js >= 0.8 renamed the CSL "templates" register to "styles".
function cslConfig(): { styles: Register; locales: Register } {
  const csl = plugins.config.get('@csl') as any
  return { styles: csl.styles ?? csl.templates, locales: csl.locales }
}
const hasStyle = (name: string) => !!cslConfig().styles.get(name)

// Snapshot of the bundled Vancouver style under a private name, so a custom
// (possibly broken) style registered as "vancouver" can't break the fallback.
const FALLBACK_STYLE = '__slidev_citations_fallback__'
function fallbackStyle(): string {
  const { styles } = cslConfig()
  if (!styles.get(FALLBACK_STYLE)) {
    const xml = styles.get('vancouver')
    if (xml) styles.add(FALLBACK_STYLE, xml)
  }
  return FALLBACK_STYLE
}
// Take the snapshot at load time, before any user style can be registered.
fallbackStyle()

export const defaultConfig: BiblioConfig = {
  template:          'vancouver',
  locale:            'en-US',
  numerical_ref:     false,
  tooltips:          false,
  footnotes:         'none',
  item_per_page:     undefined,
  show_id:           undefined,
  csl_template_file: undefined,
  csl_locales_file:  undefined,
  csl_style_url:     undefined,
  debug:             false,
}

// Null-prototype objects: citation keys like "constructor" must not hit Object.prototype
const dict = <T>(): Record<string, T> => Object.create(null)

export const version        = ref(0)
export const isInit         = ref(false)
export const isNumericStyle = ref(false)

let _config:      BiblioConfig = { ...defaultConfig }
let _override:    Partial<BiblioConfig> = {}
let _remoteStyle: string | undefined  // style name registered from csl_style_url
let _bibPage:     number | undefined  // slide number of the <BiblioList>
let _cite:        any          = undefined
let _initPromise: Promise<void> | null = null
const _pendingInputs = new Set<string>()
let _nitem        = 1
let _updatePending = false
let _biborder:    string[] = []
let _bibOther:    Record<string, BibOther> = dict()
let _formatCache: Record<string, any>     = dict()
let _etAlCache:   Record<string, { min: number; useFirst: number }> = dict()

const _bibprop:   Record<string, BibProp>  = dict()
const _entryMeta: Record<string, { author: string; year: string; cite_num: number | null }> = dict()
let   _urefCount  = 0
const _urefIdx:   Record<string, number>   = dict()

function dbg(...args: unknown[]) {
  if (_config.debug) console.log('[slidev-addon-citations]', ...args)
}

async function fetchOk(url: string, msg: string): Promise<Response> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${msg} (HTTP ${r.status})`)
  return r
}
const fetchText = (url: string, msg: string) => fetchOk(url, msg).then(r => r.text())
const fetchJson = (url: string, msg: string) => fetchOk(url, msg).then(r => r.json())

// Parses et-al-min / et-al-use-first from the CSL template XML.
// Prefers bibliography settings; falls back to citation settings.
// Returns {min:0} when no threshold is defined (= show all authors).
function getEtAlConfig(template: string): { min: number; useFirst: number } {
  if (_etAlCache[template]) return _etAlCache[template]
  const xml = cslConfig().styles.get(template)
  if (!xml) return (_etAlCache[template] = { min: 0, useFirst: 1 })
  const pick = (section: string) => {
    const block = xml.match(new RegExp(`<${section}[\\s\\S]*?<\\/${section}>`))
    if (!block) return null
    const minM = block[0].match(/et-al-min="(\d+)"/)
    const useM = block[0].match(/et-al-use-first="(\d+)"/)
    return minM ? { min: parseInt(minM[1]), useFirst: useM ? parseInt(useM[1]) : 1 } : null
  }
  return (_etAlCache[template] = pick('bibliography') ?? pick('citation') ?? { min: 0, useFirst: 1 })
}

function extractAuthor(entry: any, etAl?: { min: number; useFirst: number }): string {
  const people: any[] = entry.author ?? entry.editor ?? []
  if (!people.length)
    return String(entry.title ?? entry.id ?? '?').split(' ').slice(0, 3).join(' ')
  const fmt = ({ family, literal, given }: any) =>
    (given ? given[0] + '. ' : '') + (family ?? literal ?? '?')
  if (etAl && etAl.min > 0 && people.length >= etAl.min)
    return people.slice(0, Math.max(1, etAl.useFirst)).map(fmt).join(', ') + ' et al.'
  return fmt(people[0])
}

// Extracts the author portion from a CSL in-text citation, respecting the style's
// et-al rules. "(Smith et al., 2023)" → "Smith et al."; null for numeric styles.
function authorFromCiteId(citeId: string): string | null {
  if (citeId.startsWith('(') && citeId.endsWith(')')) {
    const inner = citeId.slice(1, -1)
    const m = inner.match(/,?\s*\d{4}[a-z]?\s*$/)
    if (m) return inner.slice(0, m.index).trim() || null
  }
  const m = citeId.match(/\s+\d{4}[a-z]?\s*$/)
  return m ? citeId.slice(0, m.index).trim() || null : null
}

function extractYear(entry: any): string {
  return String(entry?.issued?.['date-parts']?.[0]?.[0] ?? '')
}

function shortBib(entry: any, fallback: string, etAl?: { min: number; useFirst: number }): string {
  return extractAuthor(entry, etAl) + ', ' + (entry.title ?? fallback)
}

function withSupplement(cite: string, supplement: string | null): string {
  if (!supplement) return cite
  const s = ', ' + supplement
  if (cite.endsWith(')')) return cite.slice(0, -1) + s + ')'
  if (cite.endsWith(']')) return cite.slice(0, -1) + s + ']'
  return cite + s
}

// citeproc/citation-js keep items in plain objects, so keys such as "constructor"
// collide with Object.prototype. Such keys get a private prefix internally and are
// mapped back for display and export. Keys that already start with the prefix are
// escaped the same way, so the mapping is reversible and collision-free:
//   "constructor" -> "__cite__constructor", "__cite__x" -> "__cite____cite__x".
// Numeric ids are normalized to strings.
const ID_PREFIX = '__cite__'
const needsPrefix = (id: string) => id in Object.prototype || id.startsWith(ID_PREFIX)
export const toInternalId = (id: string) => needsPrefix(id) ? ID_PREFIX + id : id
export const toExternalId = (id: string) => id.startsWith(ID_PREFIX) ? id.slice(ID_PREFIX.length) : id

// citation-js keeps entry objects across add(), so each entry is encoded exactly once.
const _normalized = new WeakSet<object>()
function normalizeIds() {
  for (const e of _cite?.data ?? []) {
    if (_normalized.has(e)) continue
    e.id = toInternalId(String(e.id ?? ''))
    _normalized.add(e)
  }
}

function addRef(input: unknown) {
  try {
    _cite = _cite ? _cite.add(input) : new Citejs(input)
    normalizeIds()
  } catch (e) {
    console.error('[slidev-addon-citations] failed to add bibliography entry:', e)
  }
}

function scheduleUpdate() {
  if (_updatePending) return
  _updatePending = true
  Promise.resolve().then(() => { _updatePending = false; rebuildBib() })
}

function urefId(input: string): number {
  return _urefIdx[input] ?? (_urefIdx[input] = ++_urefCount)
}

function rebuildBib() {
  try {
    rebuildBibUnsafe()
  } catch (e) {
    console.error(`[slidev-addon-citations] CSL style "${_config.template}" failed; retrying with the built-in Vancouver style:`, e)
    _formatCache = dict()
    try { rebuildBibUnsafe(fallbackStyle()); return } catch (e2) { e = e2 }
    console.error('[slidev-addon-citations] failed to build bibliography:', e)
  }
}

function rebuildBibUnsafe(forceTemplate?: string) {
  if (!_cite) return
  const { locale, numerical_ref } = _config
  let template = forceTemplate ?? _config.template
  if (!hasStyle(template)) {
    console.warn(`[slidev-addon-citations] CSL style "${template}" is not loaded; falling back to the built-in Vancouver style`)
    template = fallbackStyle()
  }

  const allIds: string[] = [...new Set<string>(_cite.getIds())]
  const byId = new Map<string, any>(_cite.data.map((e: any) => [String(e.id), e]))

  const sorted = allIds
    .map(id => {
      const p = _bibprop[id] ?? { pages: [0], idx: UNKNOWN_ORDER }
      return { id, order: Number(p.pages[0]) * (_nitem + 10) + p.idx }
    })
    .sort((a, b) => a.order - b.order)

  const i      = sorted.findIndex(x => x.order >= UNKNOWN_ORDER)
  const splitAt = i === -1 ? sorted.length : i
  const cited   = sorted.slice(0, splitAt)
  const citedIds = cited.map(x => x.id)

  const etAl = getEtAlConfig(template)

  // Numeric styles embed the position in full_bib: drop the cache if the order changed
  if (citedIds.length !== _biborder.length || citedIds.some((id, k) => _biborder[k] !== id))
    _formatCache = dict()
  // Invalidate stale cache entries, then format any that are missing
  citedIds.forEach(id => {
    const c = _formatCache[id]
    if (c && (c.template !== template || c.locale !== locale)) delete _formatCache[id]
  })
  if (citedIds.some(id => !_formatCache[id])) {
    ;(_cite.format('bibliography', { entry: citedIds, template, lang: locale, asEntryArray: true, nosort: true }) as [string, string][])
      .forEach(([id, full_bib]) => {
        const entry = byId.get(id)
        if (!entry) return
        _formatCache[id] = { template, locale, full_bib, short_bib: shortBib(entry, full_bib, etAl), author: extractAuthor(entry, etAl), year: extractYear(entry) }
      })
  }

  // Detect numeric style by probing the first entry's citation
  let numeric = numerical_ref
  let [open, close] = ['[', ']']
  if (!numeric && citedIds.length > 0) {
    try {
      const probe = (_cite.format('citation', { entry: citedIds[0], template, lang: locale, citationsPre: [] }) as string).trim()
      numeric = NUMERIC_CITE_RE.test(probe)
      if (numeric) {
        // Preserve the style's delimiters: "(1)" for Vancouver, "[1]" for IEEE, "1" for superscript
        open  = /^[[(]/.test(probe) ? probe[0] : ''
        close = /[\])]$/.test(probe) ? probe[probe.length - 1] : ''
      }
    } catch (e) { dbg('numeric probe failed', e) }
  }
  isNumericStyle.value = numeric
  _biborder = citedIds

  const pre: string[] = []
  cited.forEach(({ id }, i) => {
    const cached = _formatCache[id] ?? {}
    const prop   = _bibprop[id]
    prop.full_bib  = cached.full_bib  ?? ''
    prop.short_bib = cached.short_bib ?? ''
    prop.id        = id
    try {
      prop.cite_id = numeric
        ? `${open}${i + 1}${close}`
        : _cite.format('citation', { entry: id, template, lang: locale, citationsPre: pre }) as string
    } catch (e) {
      prop.cite_id = `[${toExternalId(id)}]`
      dbg('citation format failed for', id, e)
    }
    pre.push(id)
    _entryMeta[id] = {
      author:   (numeric ? null : authorFromCiteId(prop.cite_id!)) ?? cached.author ?? '',
      year:     cached.year ?? '',
      cite_num: i + 1,
    }
  })

  _bibOther = dict()
  sorted.slice(splitAt).forEach(({ id }) => {
    const entry = byId.get(id)
    if (!entry) return
    const s = shortBib(entry, id, etAl)
    _bibOther[id]  = { id, cite_id: `[${toExternalId(id)}]`, full_bib: s, short_bib: s }
    _entryMeta[id] = { author: extractAuthor(entry, etAl), year: extractYear(entry), cite_num: null }
  })

  if (isInit.value) version.value++
}

const CONFIG_KEYS = Object.keys(defaultConfig) as (keyof BiblioConfig)[]

function resolveConfig(): BiblioConfig {
  const cfg: BiblioConfig = { ...defaultConfig, ...(sliconfig?.biblio ?? {}), ..._override }
  // A style loaded from csl_style_url replaces the template unless one was set explicitly
  // for this slide or a template file is in use.
  if (_remoteStyle && !_override.template && !cfg.csl_template_file) cfg.template = _remoteStyle
  return cfg
}

function applyConfig(): boolean {
  const next = resolveConfig()
  if (CONFIG_KEYS.every(k => _config[k] === next[k])) return false
  _config      = next
  _formatCache = dict()
  _etAlCache   = dict()
  if (isInit.value) {
    if (hasStyle(next.template)) scheduleUpdate()
    else ensureStyle(next.template).then(() => { _formatCache = dict(); _etAlCache = dict(); scheduleUpdate() })
  }
  dbg('config updated', { template: next.template, locale: next.locale })
  return true
}

// Apply per-slide frontmatter overrides on top of the global headmatter config.
// Note: numbering and formatting are global, so overrides affect the whole deck.
export function syncConfig(override: Partial<BiblioConfig> = {}): boolean {
  _override = { ...(override ?? {}) }
  return applyConfig()
}

// Fetch a CSL style from the official repository if it isn't registered yet.
const _styleRequests = new Map<string, Promise<void>>()
function ensureStyle(name: string): Promise<void> {
  if (hasStyle(name)) return Promise.resolve()
  if (!/^[\w.-]+$/.test(name)) {
    console.warn(`[slidev-addon-citations] invalid CSL style name "${name}"`)
    return Promise.resolve()
  }
  let req = _styleRequests.get(name)
  if (!req) {
    req = fetchText(CSL_REPO + name + '.csl', `Could not fetch CSL style "${name}"`)
      .then(xml => { cslConfig().styles.add(name, xml); dbg('auto-loaded CSL style:', name) })
      .catch(e => console.warn(`[slidev-addon-citations] could not auto-load CSL style "${name}":`, e))
    _styleRequests.set(name, req)
  }
  return req
}

function registerAll(register: Register, data: unknown, kind: string) {
  if (!data || typeof data !== 'object') throw new Error(`expected a JSON object of ${kind}s`)
  for (const [name, xml] of Object.entries(data as Record<string, unknown>)) {
    if (typeof xml !== 'string') { console.warn(`[slidev-addon-citations] skipping invalid CSL ${kind} "${name}"`); continue }
    register.add(name, xml)
    dbg(`loaded CSL ${kind}:`, name)
  }
}

export function init(): Promise<void> {
  if (_initPromise) return _initPromise

  _config = resolveConfig()
  const { styles, locales } = cslConfig()
  const tasks: Promise<void>[] = []
  const tpl = _config.template

  if (tpl && !_config.csl_template_file && !_config.csl_style_url) tasks.push(ensureStyle(tpl))

  if (_config.csl_template_file) {
    const f = _config.csl_template_file
    tasks.push(
      fetchJson(publicUrl(f), 'Failed loading CSL template file')
        .then(t => registerAll(styles, t, 'style'))
        .catch(e => console.error(`[slidev-addon-citations] invalid template file biblio/${f}:`, e))
    )
  }

  if (_config.csl_locales_file) {
    const f = _config.csl_locales_file
    tasks.push(
      fetchJson(publicUrl(f), 'Failed loading CSL locales file')
        .then(t => registerAll(locales, t, 'locale'))
        .catch(e => console.error(`[slidev-addon-citations] invalid locales file biblio/${f}:`, e))
    )
  }

  if (_config.csl_style_url) {
    const url = _config.csl_style_url
    tasks.push(
      fetchText(url, 'Failed loading csl_style_url')
        .then(xml => {
          const name = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() ?? '').replace(/\.csl$/, '') || 'custom-style'
          styles.add(name, xml)
          _remoteStyle = name
          dbg('loaded remote CSL style:', name)
        })
        .catch(e => console.error('[slidev-addon-citations] failed to load csl_style_url:', url, e))
    )
  }

  const files: string[] = _config.filename
    ? (Array.isArray(_config.filename) ? _config.filename : [_config.filename])
    : []
  files.forEach(f => {
    dbg('loading bibliography:', f)
    tasks.push(
      fetchText(publicUrl(f), `Failed loading bibliography file biblio/${f}`)
        .then(t => addRef(t))
        .catch((e: unknown) => console.error('[slidev-addon-citations]', e))
    )
  })

  _initPromise = Promise.all(tasks).then(async () => {
    // The active slide may switch template (possibly several times) while loading
    for (;;) {
      _config = resolveConfig()
      const wanted = _config.template
      if (hasStyle(wanted)) break
      await ensureStyle(wanted)
      if (resolveConfig().template === wanted) { _config = resolveConfig(); break }
    }
    _formatCache = dict()
    isInit.value = true
    dbg('citation engine initialized')
    rebuildBib()
  })
  return _initPromise
}

// Registers the slide that hosts <BiblioList> so citations can link to it.
export function registerBibPage(page: number) {
  if (_bibPage === page) return
  _bibPage = page
  if (isInit.value) scheduleUpdate()
}

export function add(id: string | null, page: number, input?: string | null): string | null {
  if (id == null || id === '') {
    if (input) id = 'Tid' + urefId(input)
    else return null
  }
  id = toInternalId(String(id))

  let changed = false
  let prop = _bibprop[id]

  if (!prop) {
    _bibprop[id] = prop = { pages: [page], idx: _nitem }
    changed = true
  }

  // Resolve external input (DOI, BibTeX string, …) once per id, even if
  // several <Cite> components reference it before the request completes.
  if (input && !_pendingInputs.has(id) && !getAllIds().includes(id)) {
    _pendingInputs.add(id)
    const key = id
    ;(plugins.input.chainAsync(input) as Promise<any[]>)
      .then(csl => {
        if (!csl?.length) throw new Error('empty result')
        csl[0].id = toExternalId(key)  // encoded again by normalizeIds()
        addRef(csl[0])
        scheduleUpdate()
      })
      .catch((e: unknown) => {
        _pendingInputs.delete(key)  // allow a retry on next mount
        console.error('[slidev-addon-citations] failed to resolve input:', input, e)
      })
  }

  if (page && !prop.pages.includes(page)) {
    changed = true
    if (prop.pages[0] < page) {
      prop.pages.push(page)
    } else {
      prop.pages.push(prop.pages[0])
      prop.pages[0] = page
      prop.idx = _nitem
    }
  }

  _nitem++
  if (changed && isInit.value) scheduleUpdate()
  return id
}

// One footnote block per slide: the first <Cite> that claims the page renders it.
// Keyed by the rendered slide instance (its clicks context), so presenter
// previews, overview thumbnails and print mode each get their own footnote.
const _footOwner = new WeakMap<object, symbol>()
export function claimFootnote(slide: object, token: symbol): boolean {
  if (!_footOwner.has(slide)) _footOwner.set(slide, token)
  return _footOwner.get(slide) === token
}
export function releaseFootnote(slide: object, token: symbol) {
  if (_footOwner.get(slide) !== token) return
  _footOwner.delete(slide)
  if (isInit.value) version.value++  // let another citation on the page take over
}

export function get(id: string): BibProp | BibOther | undefined {
  return _bibprop[id] ?? _bibOther[id]
}

// External (user-facing) keys of all loaded entries, e.g. for error messages.
export function getAllKeys(): string[] { return getAllIds().map(toExternalId) }

export function getAllIds(): string[] {
  return _cite ? [...new Set<string>(_cite.getIds())] : []
}

export function getKnownIds(): string[] { return _biborder }
export function getBibPage(): number | undefined { return _bibPage }

export function getAllBibInPage(page: number): [number[], string[]] {
  const ids: string[] = [], idxs: number[] = []
  for (const [k, v] of Object.entries(_bibprop))
    if (v.pages.includes(page)) { ids.push(k); idxs.push(v.idx) }
  return [idxs, ids]
}

export function exportBib(ids: string[], format: 'bibtex' | 'json'): string {
  if (!_cite) throw new Error('[slidev-addon-citations] not initialized')
  // citation-js output plugins ignore `entry` for bibtex and have no "json" format,
  // so export a filtered copy of the CSL-JSON data instead.
  const wanted = new Set(ids)
  const data = (_cite.data as any[])
    .filter(e => wanted.has(e.id))
    .map(e => {
      const key = toExternalId(e.id)
      // citation-js derives BibTeX keys from `citation-key` (or metadata), not `id`
      return { ...e, id: key, 'citation-key': key }
    })
  if (format === 'json') return JSON.stringify(data, null, 2)
  return new Citejs(data).format('bibtex') as string
}

export function formatCitation(id: string, form: CitationForm = 'normal', supplement: string | null = null): string {
  const prop = get(id)
  if (!prop?.cite_id) {
    dbg('formatCitation: missing cite_id for', id, 'known:', getAllIds())
    return '(#RefErr)'
  }

  const meta   = _entryMeta[id] ?? {}
  const author = meta.author || authorFromCiteId(prop.cite_id) || ''
  const year   = meta.year || ''
  const cited  = withSupplement(prop.cite_id, supplement)

  switch (form) {
    case 'author': return author || prop.cite_id
    case 'year':   return year   || prop.cite_id
    case 'prose':
      if (!author) return cited
      if (isNumericStyle.value) return author + ' ' + cited
      return author + ' ' + (year ? withSupplement(`(${year})`, supplement) : cited)
    case 'full':
      return (prop as BibProp).full_bib ?? prop.cite_id
    case 'ref':
    case 'normal':
    default:
      return cited
  }
}
