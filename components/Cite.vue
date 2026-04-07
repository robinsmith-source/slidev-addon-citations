<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { citation_state } from "./CiteEngine"
import { useSlideContext } from '@slidev/client'

const { $slidev, $route, $frontmatter } = useSlideContext()
const my_page = $route.no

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

const showTooltips = ref(bibSlideConfig.tooltips)
const refnum = ref('')
const reftext = ref('')
const footpageBib = ref<Array<any> | null>(null)
const bibPage = ref<number | undefined>(undefined)

let myid = citation_state.add(props.bref, my_page, props.input)

function update_bib() {
  if (!citation_state.state.is_init) return

  bibPage.value = citation_state.get_bibpage()

  if (myid == null) {
    refnum.value = '(#Noid)'
    return
  }

  const bib = citation_state.get(myid)
  if (!bib?.cite_id) {
    refnum.value = '(#RefErr)'
    reftext.value = (props.bref ?? '') + ': ERROR ref not found'
    showTooltips.value = true
    footpageBib.value = null
    return
  }

  refnum.value = citation_state.format_citation(myid, props.form, props.supplement)
  reftext.value = bib.full_bib ?? ''
  showTooltips.value = bibSlideConfig.tooltips

  const [idxs, ids] = citation_state.get_allbibinpage(my_page)
  const myIdx = citation_state.get(myid)?.idx
  if (idxs.length && Math.min(...idxs) === myIdx) {
    footpageBib.value = ids.map(v => citation_state.get(v)).filter(v => v?.id) ?? null
  } else {
    footpageBib.value = null
  }
}

watch(citation_state.state.version, update_bib)

citation_state.init().then(() => update_bib())
</script>

<template>
  <!-- With tooltip: wrap in <a title="..."> -->
  <a v-if="refnum && showTooltips" class="biblio_tooltips" :title="reftext">
    <Link v-if="bibPage" :to="bibPage" class="biblio_ref_link">
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </Link>
    <template v-else>
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </template>
  </a>

  <!-- Without tooltip -->
  <span v-else-if="refnum" class="biblio_ref">
    <Link v-if="bibPage" :to="bibPage" class="biblio_ref_link">
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </Link>
    <template v-else>
      <span v-if="isHtmlForm" v-html="refnum"></span>
      <template v-else>{{ refnum }}</template>
    </template>
  </span>

  <!-- Footnote: only the first citation on the page renders this block -->
  <div v-if="footpageBib !== null && footpageType !== 'none'" class="biblio_foot">
    <li class="biblio_foot_elm" v-for="elm in footpageBib">
      <span class="biblio_id" v-if="showId">{{ elm.cite_id }} : </span>
      <span class="biblio_shortref" v-if="footpageType === 'short'">{{ elm.short_bib }}</span>
      <span class="biblio_fullref" v-if="footpageType === 'full'">{{ elm.full_bib }}</span>
    </li>
  </div>
</template>
