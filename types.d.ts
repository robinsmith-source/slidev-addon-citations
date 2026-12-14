export interface BiblioConfig {
  filename?: string | string[]
  template?: string
  locale?: string
  numerical_ref?: boolean
  tooltips?: boolean
  footnotes?: false | 'none' | 'short' | 'full'
  item_per_page?: number
  show_id?: boolean
  csl_template_file?: string
  csl_locales_file?: string
  csl_style_url?: string
  debug?: boolean
}

declare module '@slidev/types' {
  interface HeadmatterConfig {
    biblio?: BiblioConfig
  }

  interface SlidevConfig {
    biblio?: BiblioConfig
  }
}
