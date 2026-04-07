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

function update_bib() {
  if (!citation_state.state.is_init) return

  const entries = citation_state.get_know_ids()
  const nelm = maxItem ?? (entries.length || 1)
  const nchunks = Math.ceil((entries.length ?? 0) / nelm)

  biblio.value = []
  for (let i = 0; i < nchunks; i++) {
    biblio.value.push(
      entries.slice(i * nelm, (i + 1) * nelm).map(v => citation_state.get(v))
    )
  }
}

watch(citation_state.state.version, update_bib)

citation_state.add('bib', my_page)

citation_state.init().then(() => update_bib())
</script>

<template>
  <div class="biblio_graphy">
    <template v-for="(bibchunk, index) in biblio">
      <ul class="biblio_list" v-if="$slidev.nav.clicks === index">
        <li class="biblio_line" v-for="elm in bibchunk">
          <span class="biblio_id" v-if="showId && !elm.full_bib?.trimStart().startsWith(elm.cite_id)">{{ elm.cite_id ?? ('[' + elm.id + ']') }} </span>
          <span class="biblio_fullref">{{ elm.full_bib }}</span>
          <span class="biblio_pageref" v-if="elm.pages?.filter((p: number) => p > 0).length">
            (<template v-for="(page, i) in elm.pages.filter((p: number) => p > 0).sort((a: number, b: number) => a - b)">
              <template v-if="i !== 0">,&nbsp;</template><Link :to="page">{{ page }}</Link>
            </template>)
          </span>
        </li>
        <p class="biblio_page_counter" v-if="biblio.length > 1">{{ index + 1 }} / {{ biblio.length }}</p>
      </ul>
    </template>
    <!-- register extra clicks for pagination -->
    <template v-if="biblio.length > 1" v-for="_ in Array(biblio.length - 1).keys()">
      <div v-click></div>
    </template>
  </div>
</template>
