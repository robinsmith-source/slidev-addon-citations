<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import {
  defaultConfig, version, isInit, isNumericStyle,
  syncConfig, init, registerBibPage, get, getKnownIds,
  type BibProp, type BibOther,
} from './CiteEngine'

const { $slidev, $route, $page, $frontmatter } = useSlideContext()
const myPage: number = $route?.no ?? $page?.value ?? 0

const props = withDefaults(defineProps<{
  itemPerPage?: number
}>(), { itemPerPage: undefined })

type BibEntry = (BibProp | BibOther) & { pages_sorted: number[] }

const biblio       = ref<BibEntry[][]>([])
const activeBiblio = computed(() => $frontmatter?.biblio ?? {})
const slideConfig  = computed(() => ({ ...defaultConfig, ...$slidev.configs?.biblio, ...activeBiblio.value }))
const maxItem      = computed(() => props.itemPerPage ?? slideConfig.value.item_per_page)

// Auto-detect numeric style so IEEE and similar CSL styles show [1], [2], …
// without requiring numerical_ref: true. The startsWith guard in the template
// prevents doubling the [N] label when full_bib already contains it.
const showId = computed(() => slideConfig.value.show_id ?? isNumericStyle.value)

// True when the formatted entry already starts with its own label, e.g.
// "[1] …" (IEEE) or "1. …" (Vancouver), so we don't print the number twice.
const LEADING_LABEL_RE = /^\s*[[(]?\d+[\]).]?\s/
function hasOwnLabel(elm: BibEntry): boolean {
  const text = elm.full_bib?.trimStart() ?? ''
  return (!!elm.cite_id && text.startsWith(elm.cite_id)) || LEADING_LABEL_RE.test(text)
}

function updateBib() {
  if (!isInit.value) return
  const entries = getKnownIds()
  const nelm    = Math.max(1, maxItem.value ?? entries.length)
  biblio.value  = Array.from(
    { length: Math.ceil(entries.length / nelm) },
    (_, i) => entries
      .slice(i * nelm, (i + 1) * nelm)
      .map(v => get(v))
      .filter((e): e is BibProp | BibOther => e != null)
      .map(entry => ({
        ...entry,
        pages_sorted: ((entry as BibProp).pages ?? []).filter(p => p > 0).sort((a, b) => a - b),
      }))
  )
}

// Only the slide currently shown pushes its frontmatter overrides; otherwise every
// preloaded slide would race to set the (global) config.
const isCurrent = computed(() => $slidev.nav.currentPage === myPage)

watch(version, updateBib)
watch(maxItem, updateBib)
watch([isCurrent, activeBiblio], () => { if (isCurrent.value) syncConfig(activeBiblio.value) }, { immediate: true })

registerBibPage(myPage)
init().then(updateBib)
</script>

<template>
  <div class="biblio_graphy">
    <template v-for="(bibchunk, index) in biblio">
      <ul v-if="$slidev.nav.clicks === index" :key="`chunk-${index}`" class="biblio_list">
        <li v-for="elm in bibchunk" :key="elm.id" class="biblio_line">
          <span v-if="showId && !hasOwnLabel(elm)" class="biblio_id">
            {{ elm.cite_id ?? `[${elm.id}]` }}&nbsp;
          </span>
          <span class="biblio_fullref">{{ elm.full_bib }}</span>
          <span v-if="elm.pages_sorted?.length" class="biblio_pageref">
            (<template v-for="(page, i) in elm.pages_sorted" :key="`page-${elm.id}-${page}`">
              <template v-if="i !== 0">,&nbsp;</template><Link :to="page">{{ page }}</Link>
            </template>)
          </span>
        </li>
        <p v-if="biblio.length > 1" class="biblio_page_counter">{{ index + 1 }} / {{ biblio.length }}</p>
      </ul>
    </template>
    <!-- register extra clicks for pagination -->
    <template v-if="biblio.length > 1">
      <div v-for="n in biblio.length - 1" :key="`click-${n}`" v-click />
    </template>
  </div>
</template>
