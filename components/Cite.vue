<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useSlideContext } from '@slidev/client'
import {
  defaultConfig, version, isInit,
  syncConfig, init, add, get, getAllKeys, getKnownIds,
  formatCitation, getBibPage, getAllBibInPage, claimFootnote, releaseFootnote,
  type CitationForm, type BibProp,
} from './CiteEngine'

const { $slidev, $route, $page, $frontmatter, $clicksContext } = useSlideContext()
const myPage: number = $route?.no ?? $page?.value ?? 0

const props = withDefaults(defineProps<{
  bref?:       string | null
  input?:      string | null
  // Matches Typst's #cite(form: ...) — 'normal' | 'prose' | 'full' | 'author' | 'year'
  // 'ref' is a backward-compat alias for 'normal'
  form?:       string
  // Locator appended to citation, e.g. "p. 5" → "[1, p. 5]"
  supplement?: string | null
}>(), { bref: null, input: null, form: 'normal', supplement: null })

const activeBiblio = computed(() => $frontmatter?.biblio ?? {})
const slideConfig  = computed(() => ({ ...defaultConfig, ...$slidev.configs?.biblio, ...activeBiblio.value }))

const ALLOWED_FORMS = new Set<string>(['normal', 'prose', 'full', 'author', 'year', 'ref'])
const normalizedForm = computed<CitationForm>(() =>
  ALLOWED_FORMS.has(props.form ?? '') ? props.form as CitationForm : 'normal'
)

const footpageType = computed(() => {
  const f = slideConfig.value.footnotes
  return f === true ? 'short' : f === false || f == null ? 'none' : String(f)
})
const showId = computed(() =>
  slideConfig.value.show_id ?? (footpageType.value === 'short' || slideConfig.value.numerical_ref))

const wrapperTag    = computed(() => showTooltips.value ? 'a' : 'span')

const showTooltips  = ref(slideConfig.value.tooltips)
const refnum        = ref('')
const reftext       = ref('')
const footpageBib   = ref<BibProp[] | null>(null)
const bibPage       = ref<number | undefined>(undefined)

const myid = add(props.bref ?? null, myPage, props.input)
const footToken = Symbol('footnote')
// Identifies this rendering of the slide (presenter previews etc. have their own)
const slideInstance: object = $clicksContext ?? {}
let disposed = false
onUnmounted(() => {
  disposed = true
  releaseFootnote(slideInstance, footToken)
})

function updateBib() {
  if (disposed || !isInit.value) return
  bibPage.value = getBibPage()

  if (myid == null) {
    refnum.value = '(#Noid)'
    return
  }

  const bib = get(myid)
  if (!bib?.cite_id) {
    refnum.value    = '(#RefErr)'
    reftext.value   = `${props.bref ?? ''}: ref not found. Known: ${getAllKeys().slice(0, 8).join(', ')}`
    showTooltips.value = true
    footpageBib.value  = null
    return
  }

  refnum.value       = formatCitation(myid, normalizedForm.value, props.supplement)
  reftext.value      = bib.full_bib ?? ''
  showTooltips.value = slideConfig.value.tooltips

  const [, ids] = getAllBibInPage(myPage)
  footpageBib.value = claimFootnote(slideInstance, footToken)
    ? ids.map(v => get(v))
        .filter((v): v is BibProp => v != null && 'idx' in v && !!v.cite_id)
        // object key order puts integer-like keys ("123") first: sort by citation order
        .sort((a, b) => getKnownIds().indexOf(a.id!) - getKnownIds().indexOf(b.id!))
    : null
}

// Only the slide currently shown pushes its frontmatter overrides; otherwise every
// preloaded slide would race to set the (global) config.
const isCurrent = computed(() => $slidev.nav.currentPage === myPage)

watch(version, updateBib)
watch(() => [props.form, props.supplement], updateBib)
watch([isCurrent, activeBiblio], () => { if (isCurrent.value) syncConfig(activeBiblio.value) }, { immediate: true })

init().then(updateBib)
</script>

<template>
  <component
    :is="wrapperTag"
    v-if="refnum"
    :class="showTooltips ? 'biblio_tooltips' : 'biblio_ref'"
    :title="showTooltips ? reftext : undefined"
  >
    <!-- Rendered as text: citation data may come from remote sources (DOI), never use v-html -->
    <Link v-if="bibPage" :to="bibPage" class="biblio_ref_link">{{ refnum }}</Link>
    <span v-else>{{ refnum }}</span>
  </component>

  <!-- Footnote: only the first citation on the page renders this block -->
  <ul v-if="footpageBib?.length && footpageType !== 'none'" class="biblio_foot">
    <li v-for="elm in footpageBib" :key="elm.id" class="biblio_foot_elm">
      <span v-if="showId" class="biblio_id">{{ elm.cite_id }} : </span>
      <span v-if="footpageType === 'short'" class="biblio_shortref">{{ elm.short_bib }}</span>
      <span v-if="footpageType === 'full'"  class="biblio_fullref" >{{ elm.full_bib  }}</span>
    </li>
  </ul>
</template>
