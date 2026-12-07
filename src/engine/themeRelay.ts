export type AtlasTheme = 'paper' | 'ink'

export const THEME_STORAGE_KEY = 'mossnyx-theme'

export function resolveInitialTheme({
  search = '',
  storage = null,
}: {
  search?: string
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
} = {}): { theme: AtlasTheme; shouldStripQuery: boolean } {
  const params = new URLSearchParams(search)
  const queryTheme = params.get('theme')

  if (queryTheme === 'ink' || queryTheme === 'paper') {
    try {
      storage?.setItem(THEME_STORAGE_KEY, queryTheme)
    } catch {
      /* ignore storage access errors */
    }
    return { theme: queryTheme, shouldStripQuery: true }
  }

  let savedTheme: AtlasTheme = 'paper'
  try {
    if (storage?.getItem(THEME_STORAGE_KEY) === 'ink') {
      savedTheme = 'ink'
    }
  } catch {
    /* ignore storage access errors */
  }
  return { theme: savedTheme, shouldStripQuery: false }
}

export function stripThemeQuery(href: string): string {
  const url = new URL(href, 'https://football.mossnyx.xyz')
  url.searchParams.delete('theme')
  return `${url.pathname}${url.search}${url.hash}`
}

export function buildThemeRelayHref(baseUrl: string, theme: AtlasTheme): string {
  if (theme !== 'ink') return baseUrl
  const url = new URL(baseUrl)
  url.searchParams.set('theme', 'ink')
  return url.toString()
}
