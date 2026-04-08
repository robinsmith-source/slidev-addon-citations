<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { citation_state } from "./CiteEngine"
import { useSlideContext } from '@slidev/client'

const { $slidev, $route, $frontmatter } = useSlideContext()
const my_page = $route.no

const props = defineProps({
  itemPerPage: { type: Number, default: undefined },
})

const biblio = ref<Array<Array<any>>>([])

const bibSlideConfig = { ...citation_state.default_config, ...$slidev.configs?.biblio, ...$frontmatter?.biblio }
const maxItem = props.itemPerPage ?? bibSlideConfig.item_per_page
// Auto-detect numeric style from the actual cite_id values so that IEEE and
// other numeric CSL styles show [1], [2], … even without numerical_ref: true.
// The startsWith guard in the template prevents double numbers when full_bib
// already contains the [N] label (IEEE CSL embeds it in the formatted text).
const showId = computed(() => {
  if (bibSlideConfig.show_id !== undefined) return bibSlideConfig.show_id
  return citation_state.state.is_numeric_style
})
const activeBiblioConfig = computed(() => $frontmatter?.biblio ?? {})

function sortedPositivePages(pages?: number[]) {
  if (!Array.isArray(pages) || pages.length === 0) return []
  return pages.filter((p) => p > 0).sort((a, b) => a - b)
}

function update_bib() {
  if (!citation_state.state.is_init) return

  const entries = citation_state.get_known_ids()
  const nelm = maxItem ?? (entries.length || 1)
  const nchunks = Math.ceil((entries.length ?? 0) / nelm)

  biblio.value = []
  for (let i = 0; i < nchunks; i++) {
    biblio.value.push(
      entries
        .slice(i * nelm, (i + 1) * nelm)
        .map((v) => citation_state.get(v))
        .filter(Boolean)
        .map((entry: any) => ({ ...entry, pages_sorted: sortedPositivePages(entry.pages) }))
    )
  }
}

watch(citation_state.state.version, update_bib)
watch(activeBiblioConfig, () => citation_state.sync_config(activeBiblioConfig.value))
watch(() => $route.no, () => citation_state.sync_config($frontmatter?.biblio ?? {}))

citation_state.add('bib', my_page)

citation_state.sync_config($frontmatter?.biblio ?? {})
citation_state.init().then(() => update_bib())
</script>

<template>
  <div class="biblio_graphy">
    <template v-for="(bibchunk, index) in biblio">
      <ul class="biblio_list" v-if="$slidev.nav.clicks === index" :key="`chunk-${index}`">
        <li class="biblio_line" v-for="elm in bibchunk" :key="elm.id">
          <span class="biblio_id" v-if="showId && !elm.full_bib?.trimStart().startsWith(elm.cite_id)">{{ elm.cite_id ?? ('[' + elm.id + ']') }} </span>
          <span class="biblio_fullref">{{ elm.full_bib }}</span>
          <span class="biblio_pageref" v-if="elm.pages_sorted?.length">
            (<template v-for="(page, i) in elm.pages_sorted" :key="`page-${elm.id}-${page}`">
              <template v-if="i !== 0">,&nbsp;</template><Link :to="page">{{ page }}</Link>
            </template>)
          </span>
        </li>
        <p class="biblio_page_counter" v-if="biblio.length > 1">{{ index + 1 }} / {{ biblio.length }}</p>
      </ul>
    </template>
    <!-- register extra clicks for pagination -->
    <template v-if="biblio.length > 1" v-for="n in Array.from({ length: biblio.length - 1 }, (_v, i) => i)" :key="`click-${n}`">
      <div v-click />
    </template>
  </div>
</template>
