import { describe, expect, it } from 'vitest'
import { buildThemeRelayHref, resolveInitialTheme, stripThemeQuery, THEME_STORAGE_KEY } from '../engine/themeRelay'

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

describe('跨子域名主题接力 (themeRelay)', () => {
  it('优先解析 ?theme=ink|paper 并写入存储，提示清理 URL 参数', () => {
    const storage = memoryStorage()
    const ink = resolveInitialTheme({ search: '?theme=ink&foo=1', storage })
    expect(ink).toEqual({ theme: 'ink', shouldStripQuery: true })
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('ink')

    const paper = resolveInitialTheme({ search: '?theme=paper', storage })
    expect(paper).toEqual({ theme: 'paper', shouldStripQuery: true })
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('paper')
  })

  it('非法或缺失参数回退到本地存储或 paper，存储异常不抛错', () => {
    const storage = memoryStorage({ [THEME_STORAGE_KEY]: 'ink' })
    expect(resolveInitialTheme({ search: '?theme=sepia', storage })).toEqual({ theme: 'ink', shouldStripQuery: false })
    expect(resolveInitialTheme({ search: '', storage: memoryStorage() })).toEqual({ theme: 'paper', shouldStripQuery: false })

    const throwingStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') },
    }
    expect(resolveInitialTheme({ search: '?theme=ink', storage: throwingStorage })).toEqual({ theme: 'ink', shouldStripQuery: true })
    expect(resolveInitialTheme({ search: '', storage: throwingStorage })).toEqual({ theme: 'paper', shouldStripQuery: false })
  })

  it('stripThemeQuery 仅删除 theme 参数并保留其余查询串与锚点', () => {
    expect(stripThemeQuery('https://football.mossnyx.xyz/?theme=ink&view=tactics#panel')).toBe('/?view=tactics#panel')
    expect(stripThemeQuery('https://football.mossnyx.xyz/?theme=paper')).toBe('/')
  })

  it('buildThemeRelayHref 在 ink 模式追加 ?theme=ink，在 paper 模式保持洁净 URL', () => {
    expect(buildThemeRelayHref('https://mossnyx.xyz/', 'ink')).toBe('https://mossnyx.xyz/?theme=ink')
    expect(buildThemeRelayHref('https://cognition.mossnyx.xyz/', 'ink')).toBe('https://cognition.mossnyx.xyz/?theme=ink')
    expect(buildThemeRelayHref('https://mossnyx.xyz/', 'paper')).toBe('https://mossnyx.xyz/')
  })
})
