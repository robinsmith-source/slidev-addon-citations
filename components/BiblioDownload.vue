<script setup lang="ts">
import { isInit, getKnownIds, getAllIds, exportBib } from './CiteEngine'

const props = withDefaults(defineProps<{
  format?: 'bibtex' | 'json'
  cited?:  boolean
}>(), { format: 'bibtex', cited: true })

function download() {
  if (!isInit.value) return
  const ids = props.cited ? getKnownIds() : getAllIds()
  if (!ids.length) {
    console.warn('BiblioDownload: no entries to export')
    return
  }
  const fmt  = props.format === 'json' ? 'json' : 'bibtex'
  const mime = fmt === 'json' ? 'application/json' : 'application/x-bibtex'
  const ext  = fmt === 'json' ? 'json' : 'bib'
  let content: string
  try {
    content = exportBib(ids, fmt)
  } catch (e) {
    console.error('BiblioDownload: failed to format bibliography:', e)
    return
  }
  const url  = URL.createObjectURL(new Blob([content], { type: mime }))
  const a    = document.createElement('a')
  a.href     = url
  a.download = `bibliography.${ext}`
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoking synchronously can abort the download in some browsers
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <button class="biblio_download_btn" @click="download">
    <slot>Download bibliography (.{{ format === 'json' ? 'json' : 'bib' }})</slot>
  </button>
</template>
