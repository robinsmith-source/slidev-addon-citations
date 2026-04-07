import { ref } from 'vue'
import { Cite as Citejs, plugins } from "@citation-js/core"
import "@citation-js/plugin-bibtex"
import "@citation-js/plugin-csl"
import "@citation-js/plugin-doi"
import sliconfig from "/@slidev/configs"

function extractAuthorString(entry) {
  const contributors = entry.author ?? entry.editor ?? []
  if (!contributors.length)
    return (entry.title ?? entry.id ?? '?').split(' ').slice(0, 3).join(' ')
  const first = contributors[0]
  const family = first.family ?? first.literal ?? '?'
  const given = first.given ? first.given[0] + '. ' : ''
  return given + family
}

// Extract the author portion from a CSL-formatted in-text citation so that
// form="author" and form="prose" respect the style's own et-al rules.
// Works for author-date styles: "(Smith et al., 2023)" → "Smith et al."
// Falls back to null for numeric styles where no author is embedded.
function extractAuthorFromCiteId(citeId) {
  if (!citeId) return null
  // Parenthetical author-date: "(Smith et al., 2023)" or "(Smith, 2023)"
  if (citeId.startsWith('(') && citeId.endsWith(')')) {
    const inner = citeId.slice(1, -1)
    // Strip trailing ", YYYY[a-z]?" or " YYYY[a-z]?"
    const m = inner.match(/,?\s*\d{4}[a-z]?\s*$/)
    if (m) return inner.slice(0, m.index).trim() || null
  }
  // Bare author-date without parens: "Smith et al. 2023"
  const m = citeId.match(/\s+\d{4}[a-z]?\s*$/)
  if (m) return citeId.slice(0, m.index).trim() || null
  return null
}

function buildShortBib(entry, fallback) {
  return extractAuthorString(entry) + ', ' + (entry.title ?? fallback ?? '')
}

export const citation_state = {
  default_config: {
    template: 'vancouver',
    locale: 'en-US',
    numerical_ref: false,
    tooltips: false,
    footnotes: 'none',
    item_per_page: undefined,
    show_id: undefined,
    csl_template_file: undefined,
    csl_locales_file: undefined,
    csl_style_url: undefined,
  },
  state: {
    cite: undefined,
    nitem: 1,
    uref_item: [],
    is_init: false,
    init_start: false,
    bibprop: {},
    bib_other: {},
    entry_meta: {},
    // per-entry format cache: id → { template, locale, full_bib, short_bib, author, year }
    format_cache: {},
    version: ref(0),
    config: {},
    is_numeric_style: false,
    biborder: [],
    // microtask guard: coalesces multiple synchronous add() calls into one update
    update_pending: false,
  },

  // Schedule a single deferred update_full_bib() via the microtask queue.
  // All synchronous add() calls within the same tick are batched into one rebuild,
  // turning O(N²) initial renders into O(N).
  _schedule_update() {
    if (this.state.update_pending) return
    this.state.update_pending = true
    Promise.resolve().then(() => {
      this.state.update_pending = false
      this.update_full_bib()
    })
  },

  getURefItem(input) {
    const idx = this.state.uref_item.indexOf(input)
    if (idx !== -1) return idx + 1
    this.state.uref_item.push(input)
    return this.state.uref_item.length
  },

  init() {
    if (this.state.init_start)
      return Promise.resolve(this.state.cite)

    this.state.init_start = true
    const config = sliconfig?.biblio ?? {}
    this.state.config = { ...this.default_config, ...config }

    const cslConfig = plugins.config.get('@csl')
    const loadPromises = []

    // Auto-fetch CSL style by name from the CSL styles repository, just like
    // Typst's style: "ieee" / style: "chicago-author-date" etc.
    // Triggered when template is not one of the citation-js built-ins and no
    // explicit csl_template_file / csl_style_url was provided.
    const BUILTIN_TEMPLATES = new Set(['apa', 'vancouver', 'harvard1'])
    const requestedTemplate = this.state.config.template
    const alreadyRegistered = cslConfig.templates.get?.(requestedTemplate) != null
    if (
      requestedTemplate &&
      !BUILTIN_TEMPLATES.has(requestedTemplate) &&
      !alreadyRegistered &&
      !this.state.config.csl_template_file &&
      !this.state.config.csl_style_url
    ) {
      const cslUrl = 'https://raw.githubusercontent.com/citation-style-language/styles/master/' + requestedTemplate + '.csl'
      const p = fetch(cslUrl)
        .then(r => {
          if (!r.ok) throw new Error('HTTP ' + r.status)
          return r.text()
        })
        .then(xml => {
          cslConfig.templates.add(requestedTemplate, xml)
          this.state.format_cache = {}
          console.log('auto-loaded CSL style:', requestedTemplate)
        })
        .catch(e => console.warn('Could not auto-load CSL style "' + requestedTemplate + '" from registry:', e))
      loadPromises.push(p)
    }

    if (this.state.config.csl_template_file) {
      const p = fetch('biblio/' + this.state.config.csl_template_file)
        .then(r => { if (r.ok) return r.json(); throw new Error('fetch failed') })
        .then(t => {
          Object.entries(t).forEach(([name, template]) => {
            cslConfig.templates.add(name, template)
            console.log('loaded CSL template:', name)
          })
        })
        .catch(e => console.error('invalid template file biblio/' + this.state.config.csl_template_file + ':', e))
      loadPromises.push(p)
    }

    if (this.state.config.csl_locales_file) {
      const p = fetch('biblio/' + this.state.config.csl_locales_file)
        .then(r => { if (r.ok) return r.json(); throw new Error('fetch failed') })
        .then(t => {
          Object.entries(t).forEach(([name, locale]) => {
            cslConfig.locales.add(name, locale)
            console.log('loaded CSL locale:', name)
          })
        })
        .catch(e => console.error('invalid locales file biblio/' + this.state.config.csl_locales_file + ':', e))
      loadPromises.push(p)
    }

    if (this.state.config.csl_style_url) {
      const url = this.state.config.csl_style_url
      const p = fetch(url)
        .then(r => { if (r.ok) return r.text(); throw new Error('fetch failed ' + r.status) })
        .then(xml => {
          const urlParts = url.split('/')
          const templateName = urlParts[urlParts.length - 1].replace(/\.csl$/, '') || 'custom-style'
          cslConfig.templates.add(templateName, xml)
          console.log('loaded remote CSL style:', templateName)
          if (!this.state.config.csl_template_file)
            this.state.config.template = templateName
          // invalidate format cache so entries are re-rendered with new style
          this.state.format_cache = {}
          // no update_full_bib() here — the outer Promise.all handles it
        })
        .catch(e => console.error('failed to load csl_style_url:', url, e))
      loadPromises.push(p)
    }

    const filenames = Array.isArray(config.filename) ? config.filename : [config.filename]
    const bibPromises = filenames.filter(Boolean).map(f => {
      console.log('loading bibliography:', f)
      return fetch('biblio/' + f + '?raw')
        .then(r => { if (!r.ok) throw new Error('invalid file ' + f); return r.text() })
        .then(t => this.add_ref(t))
        .catch(err => console.error(err))
    })

    return Promise.all([...loadPromises, ...bibPromises])
      .then(() => {
        this.state.is_init = true
        console.log('citation engine initialized')
        this.update_full_bib()
        return this.state.cite
      })
  },

  add_input(input, id) {
    plugins.input.chainAsync(input)
      .then(csl => {
        csl[0].id = id
        this.add_ref(csl)
        this._schedule_update()
      })
      .catch(() => console.error('failed to resolve input:', input))
  },

  add_ref(input) {
    if (this.state.cite)
      this.state.cite = this.state.cite.add(input)
    else
      this.state.cite = Citejs(input)
  },

  update_full_bib() {
    if (!this.state.cite) return

    const { template, locale, numerical_ref } = this.state.config

    this.state.bib_other = {}
    // deduplicate: citation-js can return the same ID more than once when the
    // same entry is loaded from multiple source files
    const bib_ids = [...new Set(this.state.cite.getIds())]

    // Sort entries: cited first (ordered by first-page then appearance), uncited after
    const bib_id_order = bib_ids.map((id) => {
      const v = this.state.bibprop[id] ?? { pages: [0], idx: 1e30 }
      return { id, order: Number(v.pages[0]) * (this.state.nitem + 10) + v.idx }
    })
    bib_id_order.sort((a, b) => a.order - b.order)

    let nknown = bib_id_order.findIndex(a => a.order >= 1e30)
    if (nknown === -1) nknown = bib_id_order.length

    const citedOrder = bib_id_order.slice(0, nknown)
    const citedIds = citedOrder.map(u => u.id)

    // --- Bibliography formatting ---
    // Always format ALL cited entries together so numeric styles (IEEE, Vancouver,
    // Nature, …) get globally-correct [1]…[N] positions.
    // Re-format only when any entry is missing or the style/locale changed.
    const allCached = citedIds.every(id => {
      const c = this.state.format_cache[id]
      return c && c.template === template && c.locale === locale
    })

    if (!allCached && citedIds.length > 0) {
      // Invalidate any stale entries for the old style before re-populating
      citedIds.forEach(id => {
        const c = this.state.format_cache[id]
        if (c && (c.template !== template || c.locale !== locale))
          delete this.state.format_cache[id]
      })

      const formatted = this.state.cite.format('bibliography', {
        entry: citedIds,
        template,
        lang: locale,
        asEntryArray: true,
        nosort: true,
      })
      formatted.forEach(([id, full_bib]) => {
        const bidx = bib_ids.indexOf(id)
        const entry = this.state.cite.data[bidx]
        this.state.format_cache[id] = {
          template,
          locale,
          full_bib,
          short_bib: buildShortBib(entry, full_bib),
          author: extractAuthorString(entry),
          year: String(entry.issued?.['date-parts']?.[0]?.[0] ?? ''),
        }
      })
    }

    // Detect whether the CSL style produces numeric [N] citations.
    // citeproc-js returns [1] for every entry when called independently —
    // so we probe once and use positional [i+1] for all cited entries.
    let isNumericStyle = numerical_ref
    if (!numerical_ref && citedIds.length > 0) {
      const probe = this.state.cite.format('citation', {
        entry: citedIds[0],
        template,
        citationsPre: [],
      })
      isNumericStyle = /^\[\d+\]$/.test(probe)
    }
    this.state.is_numeric_style = isNumericStyle

    this.state.biborder = citedIds

    citedOrder.forEach(({ id }, i) => {
      const cached = this.state.format_cache[id] ?? {}
      const prop = this.state.bibprop[id]
      prop.full_bib  = cached.full_bib  ?? ''
      prop.short_bib = cached.short_bib ?? ''
      prop.id        = id
      prop.cite_id   = isNumericStyle
        ? '[' + (i + 1) + ']'
        : this.state.cite.format('citation', {
            entry: id,
            template,
            citationsPre: citedOrder.slice(0, i).map(x => x.id),
          })
      // For author-date styles, extract the author from the formatted citation
      // so that et-al thresholds and name formatting follow the CSL style.
      const authorFromCite = isNumericStyle ? null : extractAuthorFromCiteId(prop.cite_id)
      this.state.entry_meta[id] = { author: authorFromCite ?? cached.author ?? '', year: cached.year ?? '', cite_num: i + 1 }
    })

    // Populate bib_other for uncited entries (used by get())
    bib_id_order.slice(nknown).forEach(({ id }) => {
      const bidx = bib_ids.indexOf(id)
      const entry = this.state.cite.data[bidx]
      if (entry) {
        this.state.bib_other[id] = {
          full_bib:  buildShortBib(entry, id),
          short_bib: buildShortBib(entry, id),
          cite_id:   '[' + id + ']',
          id,
        }
        this.state.entry_meta[id] = {
          author: extractAuthorString(entry),
          year:   String(entry.issued?.['date-parts']?.[0]?.[0] ?? ''),
          cite_num: null,
        }
      }
    })

    if (this.state.is_init)
      this.state.version.value += 1
  },

  add(id, page, input) {
    if (id == null) {
      if (input != null) id = 'Tid' + this.getURefItem(input)
      else return null
    }

    let changed = false
    let prop = this.state.bibprop[id]
    if (prop === undefined) {
      this.state.bibprop[id] = { pages: [page], idx: this.state.nitem }
      prop = this.state.bibprop[id]
      changed = true
    }

    if (input != null && prop.id === undefined) {
      this.add_input(input, id)
      // add_input is async; changed = true would trigger an immediate update
      // before the DOI resolves, which is fine — it registers the slot
      changed = true
    }

    if (page && !prop.pages.includes(page)) {
      if (!prop.pages.length || prop.pages[0] < page) {
        prop.pages.push(page)
      } else {
        prop.pages.push(prop.pages[0])
        prop.pages[0] = page
        prop.idx = this.state.nitem
        changed = true
      }
    }

    this.state.nitem += 1
    // Use microtask batching: all add() calls in the same tick share one update
    if (changed) this._schedule_update()
    return id
  },

  get(id) {
    return this.state.bibprop[id] ?? this.state.bib_other[id]
  },
  get_know_ids() { return this.state.biborder },
  get_bibpage()  { return this.state.bibprop['bib']?.pages[0] },

  get_allbibinpage(page) {
    const ids = [], idxs = []
    for (const [k, v] of Object.entries(this.state.bibprop)) {
      if (v.pages.includes(page)) { ids.push(k); idxs.push(v.idx) }
    }
    return [idxs, ids]
  },

  // Render a citation in a given form, matching Typst's #cite(form: ...) API.
  // form: 'normal' | 'prose' | 'full' | 'author' | 'year'
  //   'normal' (default) — standard in-text reference: [1] or (Smith, 2023)
  //   'prose'  — author followed by reference, for use mid-sentence:
  //              "Smith et al. [1]" or "Smith et al. (2023)"
  //   'full'   — full formatted bibliography entry inline
  //   'author' — author name(s) only: "Smith et al."
  //   'year'   — year only: "(2023)"
  // supplement: optional locator, e.g. "p. 5" → "[1, p. 5]"
  // 'ref' is a backward-compat alias for 'normal'
  format_citation(id, form = 'normal', supplement = null) {
    const prop = this.get(id)
    if (!prop || !('cite_id' in prop)) return '(#RefErr)'

    const meta = this.state.entry_meta[id] ?? {}
    const sup = supplement ? ', ' + supplement : ''

    switch (form) {
      case 'author':
        return meta.author || prop.cite_id

      case 'year':
        return meta.year ? '(' + meta.year + ')' : prop.cite_id

      case 'prose': {
        const author = meta.author ?? ''
        // refpart follows the same logic as 'ref': numeric styles use [N], author-date use (year)
        let refpart
        if (this.state.is_numeric_style) {
          refpart = '[' + meta.cite_num + sup + ']'
        } else if (meta.year) {
          refpart = '(' + meta.year + sup + ')'
        } else {
          refpart = prop.cite_id
        }
        return author ? author + '\u00a0' + refpart : refpart
      }

      case 'full':
        return prop.full_bib ?? prop.cite_id

      // 'normal' — always [N] counter, regardless of CSL style
      case 'normal':
      default:
        return '[' + meta.cite_num + (sup ? sup + ']' : ']')

      // 'ref' — CSL-formatted in-text citation (author-date or numeric per style)
      case 'ref': {
        if (!supplement) return prop.cite_id
        if (this.state.is_numeric_style)
          return '[' + meta.cite_num + sup + ']'
        const ci = prop.cite_id
        if (ci.endsWith(')')) return ci.slice(0, -1) + sup + ')'
        if (ci.endsWith(']')) return ci.slice(0, -1) + sup + ']'
        return ci + sup
      }
    }
  },
}
