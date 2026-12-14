<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { citation_state } from "./CiteEngine"
import { useNav, useSlideContext } from '@slidev/client'

const { $slidev, $route, $frontmatter } = useSlideContext()
const { go, isPrintMode, slides } = useNav()
const my_page = $route.no
const ALLOWED_FORMS = new Set(['normal', 'prose', 'full', 'author', 'year', 'ref'])

const props = defineProps({
  bref:       { type: String, default: null },
  input:      { type: String, default: null },
  // Matches Typst's #cite(form: ...) — 'normal' | 'prose' | 'full' | 'author' | 'year'
  // 'ref' is a backward-compat alias for 'normal'
  form:       { type: String, default: 'normal' },
  // Locator appended to citation, e.g. "p. 5" → "[1, p. 5]"
  supplement: { type: String, default: null },
})

const bibSlideConfig = { ...citation_state.default_config, ...$slidev.configs?.biblio, ...$frontmatter?.biblio }

const footpageType = (() => {
  let t = bibSlideConfig.footnotes
  if (t === true)  t = 'short'
  if (t === false) t = 'none'
  return t as string
})()

const showId = bibSlideConfig.show_id ??
  ((footpageType === 'short' || bibSlideConfig.numerical_ref) ? true : undefined)

// form="full" produces HTML from citation-js — render with v-html
const isHtmlForm = computed(() => props.form === 'full')
const normalizedForm = computed(() => {
  return ALLOWED_FORMS.has(props.form) ? props.form : 'normal'
})
const activeBiblioConfig = computed(() => $frontmatter?.biblio ?? {})

const showTooltips = ref(bibSlideConfig.tooltips)
const refnum = ref('')
const reftext = ref('')
const footpageBib = ref<Array<any> | null>(null)
const bibPage = ref<number | undefined>(undefined)
const bibClick = ref<number | undefined>(undefined)

let myid = citation_state.add(props.bref, my_page, props.input)

if (citation_state.get_bibpage() == null) {
  const bibSlide = slides.value.find(
    (s) => (s.meta.layout ?? s.meta.slide?.frontmatter?.layout) === 'biblio',
  )
  if (bibSlide)
    citation_state.add('bib', bibSlide.no)
}

function openBib(event: MouseEvent) {
  if (isPrintMode.value || bibPage.value == null || bibClick.value == null) return
  event.preventDefault()
  event.stopPropagation()
  void go(bibPage.value, bibClick.value)
}

function update_bib() {
  if (!citation_state.state.is_init) return

  bibPage.value = citation_state.get_bibpage()
  // item_per_page is configured on the bibliography slide, not the citing slide
  const bibRoute = slides.value.find((s) => s.no === bibPage.value)
  const itemPerPage = bibRoute?.meta.slide?.frontmatter?.biblio?.item_per_page
    ?? bibSlideConfig.item_per_page
  if (itemPerPage && myid != null) {
    const idx = citation_state.get_known_ids().indexOf(myid)
    bibClick.value = idx >= 0 ? Math.floor(idx / itemPerPage) : undefined
  } else {
    bibClick.value = undefined
  }

  if (myid == null) {
    refnum.value = '(#Noid)'
    return
  }

  const bib = citation_state.get(myid)
  if (!bib?.cite_id) {
    refnum.value = '(#RefErr)'
    const known = citation_state.get_all_ids().slice(0, 8).join(', ')
    reftext.value = (props.bref ?? '') + ': ERROR ref not found. Known ids: ' + known
    showTooltips.value = true
    footpageBib.value = null
    return
  }

  refnum.value = citation_state.format_citation(myid, normalizedForm.value, props.supplement)
  reftext.value = bib.full_bib ?? ''
  showTooltips.value = bibSlideConfig.tooltips

  const [idxs, ids] = citation_state.get_allbibinpage(my_page)
  const myIdx = bib.idx
  if (idxs.length && Math.min(...idxs) === myIdx) {
    footpageBib.value = ids.map(v => citation_state.get(v)).filter(v => v?.id) ?? null
  } else {
    footpageBib.value = null
  }
}

watch(citation_state.state.version, update_bib)
// Frontmatter edits are hot-reloaded by Slidev; resync addon config on change.
watch(activeBiblioConfig, () => citation_state.sync_config(activeBiblioConfig.value))
watch(() => $route.no, () => citation_state.sync_config($frontmatter?.biblio ?? {}))

citation_state.sync_config($frontmatter?.biblio ?? {})
citation_state.init().then(() => update_bib())
</script>

<template>
  <span
    v-if="refnum"
    :class="showTooltips ? 'biblio_tooltips' : 'biblio_ref'"
    :title="showTooltips ? reftext : undefined"
    @click.capture="openBib"
  >
    <Link v-if="bibPage" :to="bibPage" class="biblio_ref_link">
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </Link>
    <span v-else>
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </span>
  </span>

  <!-- Footnote: only the first citation on the page renders this block -->
  <div v-if="footpageBib !== null && footpageType !== 'none'" class="biblio_foot">
    <li class="biblio_foot_elm" v-for="elm in footpageBib" :key="elm.id">
      <span class="biblio_id" v-if="showId">{{ elm.cite_id }} : </span>
      <span class="biblio_shortref" v-if="footpageType === 'short'">{{ elm.short_bib }}</span>
      <span class="biblio_fullref" v-if="footpageType === 'full'">{{ elm.full_bib }}</span>
    </li>
  </div>
</template>
