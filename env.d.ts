/// <reference types="vite/client" />
/// <reference types="@slidev/types/client" />

// Addon headmatter / frontmatter key
declare module '@slidev/types' {
  interface SlidevConfig {
    biblio?: Partial<import('./components/CiteEngine').BiblioConfig>
  }
}

export {}
