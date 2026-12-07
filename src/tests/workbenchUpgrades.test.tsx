// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

function installMockApi() {
  const api = {
    getDatabaseSummary: vi.fn().mockResolvedValue({ matches: 0, teams: 0, players: 0, events: 0, frames: 0, scenarios: 0 }),
    listMatches: vi.fn().mockResolvedValue([]),
    listScenarios: vi.fn().mockResolvedValue([]),
    getAppInfo: vi.fn().mockResolvedValue({ version: '0.7.0', databasePath: 'IndexedDB', platform: 'Browser' }),
    saveScenario: vi.fn().mockResolvedValue({ ok: true }),
    getRelatedMatchBundles: vi.fn().mockResolvedValue([]),
    previewImport: vi.fn().mockResolvedValue(null),
  }
  Object.defineProperty(window, 'footballApi', { configurable: true, value: api })
  return api
}

describe('足球工作台专业化与易上手升级回归', () => {
  beforeEach(() => {
    installMockApi()
  })

  afterEach(() => {
    cleanup()
    window.localStorage?.clear()
    delete document.documentElement.dataset.theme
    window.history?.replaceState?.(null, '', '/')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('数据中心可直接一键载入战术对照实验并进入带叠加图层的战术板', async () => {
    const { container } = render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())

    const loadButtons = screen.getAllByRole('button', { name: /载入实验并前往战术板/ })
    expect(loadButtons).toHaveLength(4)
    fireEvent.click(loadButtons[0])

    expect(screen.getByRole('heading', { name: '战术编辑器' })).toBeTruthy()
    expect(container.querySelectorAll('[data-player-id]')).toHaveLength(22)
    expect(container.querySelectorAll('.pitch-run-vector').length).toBeGreaterThan(0)
    expect(container.querySelectorAll('.pitch-def-line').length).toBe(1)
    expect(container.querySelectorAll('.pitch-ghost').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: '五通道网格' }))
    expect(container.querySelector('.pitch-zones-layer')).toBeTruthy()
  })

  it('编辑器内快速试算不启动 Worker、不自动入库，并展示关键指标差值', async () => {
    const workerSpy = vi.fn()
    vi.stubGlobal('Worker', workerSpy)
    const api = installMockApi()

    render(<App />)
    await waitFor(() => expect(api.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getAllByRole('button', { name: /载入实验并前往战术板/ })[0])

    fireEvent.click(screen.getByRole('button', { name: /快速试算/ }))
    const strip = screen.getByTestId('quick-preview-strip')
    expect(strip.textContent).toContain('即时试算 · 300 回合')
    expect(strip.textContent).toContain('射门率')
    expect(workerSpy).not.toHaveBeenCalled()
    expect(api.saveScenario).not.toHaveBeenCalled()
  })

  it('支持 Ctrl+Z / Ctrl+Y 撤销重做、风格预设套用与单人重置', async () => {
    render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: '直接打开战术板 →' }))

    const inspector = within(screen.getByTestId('player-inspector'))
    const duty = inspector.getByRole('combobox', { name: '职责' }) as HTMLSelectElement
    expect(duty.value).toBe('进攻')

    fireEvent.change(duty, { target: { value: '支援' } })
    expect(duty.value).toBe('支援')

    fireEvent.click(screen.getByRole('button', { name: '高位逼抢' }))
    expect(screen.getByRole('status').textContent).toContain('整体设置')

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(duty.value).toBe('支援')

    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: '重置此人' }))
    expect(duty.value).toBe('进攻')
  })

  it('Slider 按 Tab 失焦不会锁死后续撤销栈', async () => {
    render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: '直接打开战术板 →' }))

    const inspector = within(screen.getByTestId('player-inspector'))
    const slider = inspector.getByRole('slider', { name: /^向前传球/ }) as HTMLInputElement
    fireEvent.keyDown(slider, { key: 'Tab' })
    fireEvent.blur(slider)

    const duty = inspector.getByRole('combobox', { name: '职责' }) as HTMLSelectElement
    expect(duty.value).toBe('进攻')
    fireEvent.change(duty, { target: { value: '支援' } })
    expect(duty.value).toBe('支援')

    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    expect(duty.value).toBe('进攻')
  })

  it('TermTip 支持点击开关、Escape 与外部点击关闭', async () => {
    render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: '直接打开战术板 →' }))

    const tipBtn = screen.getByRole('button', { name: /解释术语：五通道与肋部/ })
    expect(tipBtn.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(tipBtn)
    expect(tipBtn.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('note').textContent).toContain('半空间')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(tipBtn.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(tipBtn)
    expect(screen.getByRole('note')).toBeTruthy()
    fireEvent.pointerDown(document.body)
    expect(tipBtn.getAttribute('aria-expanded')).toBe('false')
  })

  it('推演实验室支持 基准/修改 网络与回合回放切换及倍速控制', async () => {
    class ReplayWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      onerror: ((event: ErrorEvent) => void) | null = null
      postMessage = vi.fn(() => {
        const result = {
          baseline: {
            scenarioId: 'base',
            seed: 20260715,
            createdAt: '2026-12-06T00:00:00.000Z',
            metrics: { possessions: 300, shotRate: 0.2, averageXg: 0.03, boxEntries: 0.2, retentionRate: 0.5, averageProgression: 20, leftShare: 0.3, centreShare: 0.4, rightShare: 0.3 },
            confidenceInterval: { shotRate: [0.16, 0.24], retentionRate: [0.44, 0.56] },
            representativeSuccess: [
              { index: 0, kind: 'pass', playerId: 'home-1', targetPlayerId: 'home-2', start: { x: 6, y: 34 }, end: { x: 23, y: 58 }, success: true, probability: 0.9, note: '基准传球' },
              { index: 1, kind: 'shot', playerId: 'home-9', start: { x: 92, y: 34 }, end: { x: 105, y: 34 }, success: true, probability: 0.22, xg: 0.22, note: '基准射门' },
            ],
            representativeFailure: [],
            playerHeatmaps: { 'home-2': [{ x: 23, y: 58 }] },
            passNetwork: [{ from: 'home-1', to: 'home-2', count: 12, successRate: 0.85 }],
            qualityNotes: ['测试基准'],
          },
          modified: {
            scenarioId: 'mod',
            seed: 20260715,
            createdAt: '2026-12-06T00:00:00.000Z',
            metrics: { possessions: 300, shotRate: 0.25, averageXg: 0.04, boxEntries: 0.25, retentionRate: 0.55, averageProgression: 24, leftShare: 0.28, centreShare: 0.44, rightShare: 0.28 },
            confidenceInterval: { shotRate: [0.2, 0.3], retentionRate: [0.49, 0.61] },
            representativeSuccess: [
              { index: 0, kind: 'pass', playerId: 'home-2', targetPlayerId: 'home-7', start: { x: 35, y: 45 }, end: { x: 64, y: 59 }, success: true, probability: 0.92, note: '内切传球' },
            ],
            representativeFailure: [],
            playerHeatmaps: { 'home-2': [{ x: 35, y: 45 }] },
            passNetwork: [{ from: 'home-2', to: 'home-7', count: 16, successRate: 0.88 }],
            qualityNotes: ['测试修改'],
          },
          deltas: { shotRate: 0.05, averageXg: 0.01, boxEntries: 0.05, retentionRate: 0.05, averageProgression: 4 },
        }
        queueMicrotask(() => this.onmessage?.({ data: { type: 'result', ok: true, result } } as MessageEvent))
      })
      terminate = vi.fn()
    }
    vi.stubGlobal('Worker', ReplayWorker)

    const { container } = render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getAllByRole('button', { name: /载入实验并前往战术板/ })[0])
    fireEvent.click(within(screen.getByRole('navigation', { name: '主导航' })).getByRole('button', { name: /推演实验室/ }))
    fireEvent.click(screen.getByRole('button', { name: '运行对比推演' }))
    await screen.findByRole('heading', { name: '战术调整对比结果' })

    fireEvent.click(screen.getByRole('tab', { name: '热区与传球网络' }))
    fireEvent.click(screen.getByRole('button', { name: '基准方案' }))
    expect(screen.getByRole('button', { name: '基准方案' }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('tab', { name: '回合回放' }))
    const speedSelect = screen.getByRole('combobox', { name: '回放倍速' }) as HTMLSelectElement
    fireEvent.change(speedSelect, { target: { value: '2' } })
    expect(speedSelect.value).toBe('2')

    fireEvent.click(screen.getByRole('button', { name: '基准回合' }))
    expect(container.querySelector('.action-caption')?.textContent).toContain('基准传球')
    expect(container.querySelector('.action-caption')?.textContent).toContain('海港 门将')
  })

  it('支持 ?theme=ink 入站接力、清理 URL 参数并在站群导航中透传主题', async () => {
    window.history.replaceState(null, '', '/?theme=ink')
    render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())

    expect(window.location.search).toBe('')
    expect(window.localStorage.getItem('mossnyx-theme')).toBe('ink')
    const portals = screen.getByLabelText('Mossnyx 站群导航')
    expect(within(portals).getByRole('link', { name: '主站 ↗' }).getAttribute('href')).toBe('https://mossnyx.xyz/?theme=ink')
    expect(within(portals).getByRole('link', { name: '动物认知 ↗' }).getAttribute('href')).toBe('https://cognition.mossnyx.xyz/?theme=ink')

    fireEvent.click(screen.getByRole('button', { name: '切换宣纸白与玄墨暗房色调' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(within(portals).getByRole('link', { name: '主站 ↗' }).getAttribute('href')).toBe('https://mossnyx.xyz/')
    expect(within(portals).getByRole('link', { name: '动物认知 ↗' }).getAttribute('href')).toBe('https://cognition.mossnyx.xyz/')
  })

  it('推演结果页支持一键复制教练复盘摘要', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

    class BriefWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      onerror: ((event: ErrorEvent) => void) | null = null
      postMessage = vi.fn(() => {
        const result = {
          baseline: {
            scenarioId: 'base',
            seed: 20260715,
            createdAt: '2026-12-06T00:00:00.000Z',
            metrics: { possessions: 300, shotRate: 0.2, averageXg: 0.03, boxEntries: 0.2, retentionRate: 0.5, averageProgression: 20, leftShare: 0.3, centreShare: 0.4, rightShare: 0.3 },
            confidenceInterval: { shotRate: [0.16, 0.24], retentionRate: [0.44, 0.56] },
            representativeSuccess: [],
            representativeFailure: [],
            playerHeatmaps: {},
            passNetwork: [],
            qualityNotes: ['测试基准'],
          },
          modified: {
            scenarioId: 'mod',
            seed: 20260715,
            createdAt: '2026-12-06T00:00:00.000Z',
            metrics: { possessions: 300, shotRate: 0.26, averageXg: 0.045, boxEntries: 0.27, retentionRate: 0.54, averageProgression: 24, leftShare: 0.28, centreShare: 0.44, rightShare: 0.28 },
            confidenceInterval: { shotRate: [0.21, 0.31], retentionRate: [0.48, 0.60] },
            representativeSuccess: [],
            representativeFailure: [],
            playerHeatmaps: {},
            passNetwork: [],
            qualityNotes: ['测试修改'],
          },
          deltas: { shotRate: 0.06, averageXg: 0.015, boxEntries: 0.07, retentionRate: 0.04, averageProgression: 4 },
        }
        queueMicrotask(() => this.onmessage?.({ data: { type: 'result', ok: true, result } } as MessageEvent))
      })
      terminate = vi.fn()
    }
    vi.stubGlobal('Worker', BriefWorker)

    render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())
    fireEvent.click(screen.getAllByRole('button', { name: /载入实验并前往战术板/ })[0])
    fireEvent.click(within(screen.getByRole('navigation', { name: '主导航' })).getByRole('button', { name: /推演实验室/ }))
    fireEvent.click(screen.getByRole('button', { name: '运行对比推演' }))
    await screen.findByRole('heading', { name: '战术调整对比结果' })

    expect(screen.getByRole('list', { name: '教练复盘要点' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '复制复盘摘要' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain('教练复盘要点')
    expect(screen.getByRole('button', { name: '已复制摘要 ✓' })).toBeTruthy()
  })

  it('滚动 .page-content 时更新 #cinema-progress > i 的 scaleX 比例', async () => {
    const rafOriginal = window.requestAnimationFrame
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 1
    })
    const { container } = render(<App />)
    await waitFor(() => expect(window.footballApi.getAppInfo).toHaveBeenCalled())

    const scroller = container.querySelector('.page-content') as HTMLElement
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1200 })
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 })
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, writable: true, value: 300 })

    fireEvent.scroll(scroller)
    const bar = container.querySelector('#cinema-progress > i') as HTMLElement
    expect(bar.style.transform).toBe('scaleX(0.5000)')

    if (rafOriginal) vi.stubGlobal('requestAnimationFrame', rafOriginal)
  })
})
