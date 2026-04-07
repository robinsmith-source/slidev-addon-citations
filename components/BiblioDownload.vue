<script setup lang="ts">
import { citation_state } from "./CiteEngine"

const props = defineProps({
  // 'bibtex' | 'json' — format to download
  format: { type: String, default: 'bibtex' },
  // only cited entries (default) or all loaded entries
  cited:  { type: Boolean, default: true },
})

function download() {
  if (!citation_state.state.cite) return

  const ids = props.cited
    ? citation_state.get_know_ids()
    : citation_state.get_all_ids()

  const fmt = props.format === 'json' ? 'json' : 'bibtex'
  const mime = fmt === 'json' ? 'application/json' : 'application/x-bibtex'
  const ext  = fmt === 'json' ? 'json' : 'bib'

  let content: string
  try {
    content = citation_state.state.cite.format(fmt, { entry: ids })
  } catch (e) {
    console.error('BiblioDownload: failed to format bibliography:', e)
    return
  }

  const blob = new Blob([content], { type: mime })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `bibliography.${ext}`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <button class="biblio_download_btn" @click="download">
    <slot>Download bibliography (.{{ format === 'json' ? 'json' : 'bib' }})</slot>
  </button>
</template>
