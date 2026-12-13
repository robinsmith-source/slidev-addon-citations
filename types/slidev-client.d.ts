// Minimal typing of the parts of @slidev/client used by this addon.
// @slidev/client ships raw .ts sources that only typecheck inside the Slidev
// monorepo, so tsconfig "paths" points here instead.
import type { Ref } from 'vue'
import type { SlidevConfig } from '@slidev/types'

export interface SlideContext {
  $slidev: {
    configs: SlidevConfig
    nav: { currentPage: number; clicks: number }
  }
  $page: Ref<number>
  $clicksContext: object | undefined
  $route: { no: number } | undefined
  $frontmatter: Record<string, any>
}

export function useSlideContext(): SlideContext
