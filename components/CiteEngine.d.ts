import type { Ref } from 'vue'
import type { BiblioConfig } from '../types'

export interface CitationEntry {
  id?: string
  idx: number
  pages: number[]
  cite_id?: string
  full_bib?: string
  short_bib?: string
}

export type CitationForm = 'normal' | 'prose' | 'full' | 'author' | 'year' | 'ref'

export declare const citation_state: {
  default_config: BiblioConfig
  state: {
    cite: unknown
    nitem: number
    uref_item: string[]
    uref_idx: Record<string, number>
    is_init: boolean
    init_start: boolean
    bibprop: Record<string, CitationEntry>
    bib_other: Record<string, CitationEntry>
    entry_meta: Record<string, { author: string; year: string; cite_num: number | null }>
    format_cache: Record<string, unknown>
    version: Ref<number>
    config: BiblioConfig
    is_numeric_style: boolean
    biborder: string[]
    update_pending: boolean
  }
  sync_config: (configOverride?: Partial<BiblioConfig>) => boolean
  init: () => Promise<unknown>
  add: (id: string | null, page?: number, input?: string | null) => string | null
  add_ref: (input: unknown) => void
  add_input: (input: string, id: string) => void
  update_full_bib: () => void
  get: (id: string) => CitationEntry | undefined
  get_all_ids: () => string[]
  get_known_ids: () => string[]
  get_know_ids: () => string[]
  get_bibpage: () => number | undefined
  get_allbibinpage: (page: number) => [number[], string[]]
  format_citation: (id: string, form?: CitationForm | string, supplement?: string | null) => string
}
