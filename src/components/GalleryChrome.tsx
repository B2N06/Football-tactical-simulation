import { useEffect, useRef, useState } from 'react'
import { buildThemeRelayHref, resolveInitialTheme, stripThemeQuery, THEME_STORAGE_KEY, type AtlasTheme } from '../engine/themeRelay'

export { buildThemeRelayHref, THEME_STORAGE_KEY }
export type { AtlasTheme }

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const

const FROG_QUIPS = [
  '师傅，高位逼抢前先扎稳马步？',
  '别戳了，xG 要被你戳成世界波了。',
  '手脚发黑是球场草皮混暗房碳粉，跑完 1,200 回合再洗。',
  '宣纸配勃艮第红？像战术板挂进了美术馆。',
  '左拳护肋部，右掌拉宽度——边锋记得内切。',
  '防线拉到 90？身后空当大得够我翻两个跟头。',
  '放心，你拖球员站位时我绝不挡路。',
  '今日战术推演打卡完毕，随时撤回宣纸背面。',
] as const

export function formatSlateDate(now = new Date()): { text: string; iso: string } {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return {
    text: `DATE // ${y}.${m}.${d} — ${WEEKDAYS[now.getDay()]}`,
    iso: `${y}-${m}-${d}`,
  }
}

export function applyFootballTheme(mode: AtlasTheme): boolean {
  const isInk = mode === 'ink'
  const root = document.documentElement
  root.classList?.add('theme-switching')
  if (isInk) root.dataset.theme = 'ink'
  else delete root.dataset.theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', isInk ? '#140F11' : '#F4F0E8')
  void root.offsetHeight
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => root.classList?.remove('theme-switching'))
  } else {
    root.classList?.remove('theme-switching')
  }
  return isInk
}

export function readSavedTheme(): AtlasTheme {
  const storage = (() => {
    try {
      return window.localStorage ?? null
    } catch {
      return null
    }
  })()
  const search = typeof window !== 'undefined' ? (window.location?.search ?? '') : ''
  const { theme, shouldStripQuery } = resolveInitialTheme({ search, storage })
  if (shouldStripQuery && typeof window !== 'undefined' && window.location?.href) {
    try {
      window.history?.replaceState?.(null, '', stripThemeQuery(window.location.href))
    } catch {
      /* ignore history access errors */
    }
  }
  return theme
}

export function CinemaSlate({ onTripleTrigger }: { onTripleTrigger: () => void }) {
  const [dateInfo, setDateInfo] = useState(() => formatSlateDate())
  const [clicks, setClicks] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const update = () => setDateInfo(formatSlateDate())
    update()
    const now = new Date()
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
    const delay = Math.max(1000, Math.min(86400000, nextMidnight.getTime() - now.getTime()))
    const midnightTimer = setTimeout(update, delay)
    return () => {
      clearTimeout(midnightTimer)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const handleClick = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    const next = (clicks % 3) + 1
    setClicks(next)
    if (next === 3) {
      onTripleTrigger()
      timerRef.current = setTimeout(() => setClicks(0), 900)
      return
    }
    timerRef.current = setTimeout(() => setClicks(0), 1800)
  }

  return (
    <button
      type="button"
      id="cinema-slate"
      className="cinema-slate"
      data-clicks={String(clicks)}
      onClick={handleClick}
      aria-label="电影场记板当前日期，连续点击三次可唤醒隐藏生物"
    >
      <span className="slate-clapper" aria-hidden="true">
        <span className="slate-stripes" />
        <span className="slate-reel">FOOTBALL · 35MM</span>
      </span>
      <span className="slate-body">
        <time id="slate-date" className="slate-date" dateTime={dateInfo.iso}>{dateInfo.text}</time>
        <span className="slate-pips" aria-hidden="true">
          <span className="pip" />
          <span className="pip" />
          <span className="pip" />
        </span>
      </span>
    </button>
  )
}

interface TrailPoint { x: number; y: number; t: number }
interface Droplet { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number }
interface Burst { x: number; y: number; age: number; life: number; maxR: number }
interface BubbleItem { id: number; size: number; right: number; drift: string }

export default function GalleryChrome({
  frogSignal = 0,
  theme,
  onToggleTheme,
  scrollKey = '',
}: {
  frogSignal?: number
  theme: AtlasTheme
  onToggleTheme: () => void
  scrollKey?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const particlesCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const progressBarRef = useRef<HTMLElement | null>(null)
  const cursorRef = useRef<HTMLDivElement | null>(null)
  const reticleRef = useRef<HTMLDivElement | null>(null)
  const tagRef = useRef<HTMLSpanElement | null>(null)
  const frogBtnRef = useRef<HTMLButtonElement | null>(null)
  const pupilLRef = useRef<SVGGElement | null>(null)
  const pupilRRef = useRef<SVGGElement | null>(null)

  const [frogVisible, setFrogVisible] = useState(false)
  const [frogPhase, setFrogPhase] = useState<'idle' | 'entering' | 'leaving' | 'squishing'>('idle')
  const [poked, setPoked] = useState(false)
  const [quipIndex, setQuipIndex] = useState(0)
  const [speech, setSpeech] = useState('')
  const [bubbles, setBubbles] = useState<BubbleItem[]>([])

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const squishTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const bubbleIdRef = useRef(0)
  const prevSignalRef = useRef(frogSignal)

  const clearFrogTimers = () => {
    clearTimeout(idleTimerRef.current)
    clearTimeout(squishTimerRef.current)
    clearTimeout(leaveTimerRef.current)
  }

  const dismissFrog = () => {
    clearFrogTimers()
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setFrogVisible(false)
      setFrogPhase('idle')
      setBubbles([])
      setSpeech('')
      return
    }
    setFrogPhase('leaving')
    leaveTimerRef.current = setTimeout(() => {
      setFrogVisible(false)
      setFrogPhase('idle')
      setPoked(false)
      setBubbles([])
      setSpeech('')
    }, 420)
  }

  const scheduleRetreat = () => {
    clearTimeout(idleTimerRef.current)
    idleTimerRef.current = setTimeout(dismissFrog, 10000)
  }

  const spawnBubbles = (count: number, seed: number) => {
    const items: BubbleItem[] = Array.from({ length: count }, (_, i) => ({
      id: ++bubbleIdRef.current,
      size: 8 + ((seed + i * 5) % 10),
      right: 24 + ((i * 29 + seed * 11) % 72),
      drift: `${(i % 2 === 0 ? -1 : 1) * (8 + i * 6)}px`,
    }))
    setBubbles((prev) => [...prev.slice(-10), ...items])
    setTimeout(() => {
      const ids = new Set(items.map((item) => item.id))
      setBubbles((prev) => prev.filter((item) => !ids.has(item.id)))
    }, 1450)
  }

  const summonFrog = () => {
    clearFrogTimers()
    setFrogVisible(true)
    setFrogPhase('entering')
    setPoked(false)
    setSpeech(FROG_QUIPS[quipIndex % FROG_QUIPS.length])
    setQuipIndex((n) => n + 1)
    spawnBubbles(2, quipIndex)
    scheduleRetreat()
  }

  const pokeFrog = () => {
    clearTimeout(squishTimerRef.current)
    setFrogPhase('idle')
    requestAnimationFrame(() => {
      setFrogPhase('squishing')
      setPoked(true)
    })
    setSpeech(FROG_QUIPS[quipIndex % FROG_QUIPS.length])
    setQuipIndex((n) => n + 1)
    spawnBubbles(4, quipIndex)
    scheduleRetreat()
    squishTimerRef.current = setTimeout(() => {
      setPoked(false)
      setFrogPhase('idle')
    }, 520)
  }

  const toggleFrog = () => {
    if (frogVisible && frogPhase !== 'leaving') dismissFrog()
    else summonFrog()
  }

  useEffect(() => {
    if (frogSignal === prevSignalRef.current) return
    prevSignalRef.current = frogSignal
    if (frogVisible && frogPhase !== 'leaving') pokeFrog()
    else summonFrog()
  }, [frogSignal])

  useEffect(() => () => clearFrogTimers(), [])

  useEffect(() => {
    if (!frogVisible) return undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissFrog()
    }
    const onMove = (event: PointerEvent) => {
      if (!frogBtnRef.current || !pupilLRef.current || !pupilRRef.current) return
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      const rect = frogBtnRef.current.getBoundingClientRect()
      const cx = rect.left + rect.width * 0.5
      const cy = rect.top + rect.height * 0.35
      const dx = Math.max(-3.2, Math.min(3.2, (event.clientX - cx) * 0.015))
      const dy = Math.max(-2.6, Math.min(2.6, (event.clientY - cy) * 0.015))
      pupilLRef.current.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`
      pupilRRef.current.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('pointermove', onMove)
    }
  }, [frogVisible])

  // Frame-rate independent Canvas 2D Calligraphic Ink-Filament Trail + 35mm Viewfinder Cursor
  useEffect(() => {
    const canvas = canvasRef.current
    const cursor = cursorRef.current
    const reticle = reticleRef.current
    const tagEl = tagRef.current
    const ctx = canvas?.getContext?.('2d')
    const fineQuery = window.matchMedia?.('(hover: hover) and (pointer: fine)')
    const reducedQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!canvas || !ctx || !cursor || !reticle || !fineQuery?.matches || reducedQuery?.matches) return undefined

    const isDesktop = () => window.innerWidth > 960
    const TRAIL_LIFE_MS = 230
    const MAX_POINTS = 26

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let targetX = -120
    let targetY = -120
    let retX = -120
    let retY = -120
    let prevRetX = -120
    let lastTime = 0
    let rafId: number | null = null
    let active = false
    let pressed = false
    let yieldNative = false
    const trail: TrailPoint[] = []
    const droplets: Droplet[] = []
    const bursts: Burst[] = []

    const resizeCanvas = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resizeCanvas()

    const palette = () => {
      if (cursor.classList.contains('is-frog')) return { primary: '239, 198, 82', accent: '198, 156, 109', core: '#EFC652' }
      if (document.documentElement.dataset.theme === 'ink') return { primary: '198, 156, 109', accent: '244, 240, 232', core: '#C69C6D' }
      return { primary: '90, 24, 34', accent: '198, 156, 109', core: '#5A1822' }
    }

    const setContext = (target: EventTarget | null) => {
      const el = target && 'closest' in (target as Element) ? (target as Element) : null
      const draggingPitch = document.body.dataset.pitchDragging === '1'
      const formTarget = Boolean(el?.closest('input, select, textarea'))
      yieldNative = draggingPitch || formTarget
      cursor.classList.remove('is-hovering', 'is-frog', 'is-text')
      if (yieldNative) {
        cursor.classList.remove('is-active')
        document.body.classList.remove('has-living-cursor')
        if (tagEl && tagEl.textContent) tagEl.textContent = ''
        return
      }
      if (active) {
        cursor.classList.add('is-active')
        document.body.classList.add('has-living-cursor')
      }
      let nextTag = ''
      if (el?.closest('#milk-frog-btn, #frog-spore')) {
        cursor.classList.add('is-hovering', 'is-frog')
        nextTag = 'POKE'
      } else if (el?.closest('.pitch-player, .pitch-ball--draggable')) {
        cursor.classList.add('is-hovering')
        nextTag = 'DRAG'
      } else if (el?.closest('#cinema-slate')) {
        cursor.classList.add('is-hovering')
        nextTag = 'TAKE'
      } else if (el?.closest('#theme-toggle')) {
        cursor.classList.add('is-hovering')
        nextTag = 'MODE'
      } else if (el?.closest('a[href], button')) {
        cursor.classList.add('is-hovering')
      } else if (el?.closest('h1, h2, h3')) {
        cursor.classList.add('is-text')
      }
      if (tagEl && tagEl.textContent !== nextTag) tagEl.textContent = nextTag
    }

    const tick = (now: number) => {
      const dt = lastTime ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) : 1 / 60
      lastTime = now
      ctx.clearRect(0, 0, width, height)
      while (trail.length > 0 && now - trail[0].t > TRAIL_LIFE_MS) trail.shift()
      const colors = palette()

      if (trail.length >= 2 && !yieldNative) {
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = 1; i < trail.length; i++) {
          const p0 = trail[i - 1]
          const p1 = trail[i]
          const life = Math.max(0, 1 - (now - p1.t) / TRAIL_LIFE_MS)
          const progress = i / (trail.length - 1)
          const alpha = life * progress * progress * 0.62
          if (alpha <= 0.01) continue
          const midX = (p0.x + p1.x) * 0.5
          const midY = (p0.y + p1.y) * 0.5
          const prevMidX = i === 1 ? p0.x : (trail[i - 2].x + p0.x) * 0.5
          const prevMidY = i === 1 ? p0.y : (trail[i - 2].y + p0.y) * 0.5
          ctx.beginPath()
          ctx.moveTo(prevMidX, prevMidY)
          ctx.quadraticCurveTo(p0.x, p0.y, midX, midY)
          ctx.strokeStyle = `rgba(${colors.primary}, ${alpha.toFixed(3)})`
          ctx.lineWidth = Math.max(0.6, 6.2 * progress * life)
          ctx.stroke()
        }
      }

      const drag = Math.exp(-6.5 * dt)
      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i]
        d.age += dt
        if (d.age >= d.life) { droplets.splice(i, 1); continue }
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.vx *= drag
        d.vy *= drag
        const p = 1 - d.age / d.life
        ctx.beginPath()
        ctx.arc(d.x, d.y, Math.max(0.4, d.r * p), 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${colors.primary}, ${(p * 0.72).toFixed(3)})`
        ctx.fill()
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]
        b.age += dt
        if (b.age >= b.life) { bursts.splice(i, 1); continue }
        const p = b.age / b.life
        const radius = 5 + b.maxR * (1 - (1 - p) ** 3)
        ctx.beginPath()
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(${colors.accent}, ${((1 - p) * 0.82).toFixed(3)})`
        ctx.lineWidth = Math.max(0.6, 1.8 * (1 - p))
        ctx.stroke()
      }

      if (active && !yieldNative) {
        const hovering = cursor.classList.contains('is-hovering')
        ctx.beginPath()
        ctx.arc(targetX, targetY, pressed ? 3.2 : hovering ? 4.8 : 4.0, 0, Math.PI * 2)
        ctx.fillStyle = colors.core
        ctx.fill()
      }

      const smooth = 1 - Math.exp(-16 * dt)
      prevRetX = retX
      retX += (targetX - retX) * smooth
      retY += (targetY - retY) * smooth
      const tilt = Math.max(-7, Math.min(7, ((retX - prevRetX) / Math.max(0.008, dt)) * 0.008))
      reticle.style.transform = `translate3d(${retX.toFixed(2)}px, ${retY.toFixed(2)}px, 0) rotate(${tilt.toFixed(1)}deg)`

      const settled = trail.length <= 1 && droplets.length === 0 && bursts.length === 0 && Math.hypot(targetX - retX, targetY - retY) < 0.25
      if (!settled && (active || bursts.length > 0 || droplets.length > 0 || trail.length > 0)) {
        rafId = requestAnimationFrame(tick)
      } else {
        if (settled && active) {
          retX = targetX
          retY = targetY
          reticle.style.transform = `translate3d(${retX.toFixed(2)}px, ${retY.toFixed(2)}px, 0) rotate(0deg)`
        }
        rafId = null
        lastTime = 0
      }
    }

    const wake = () => {
      if (!rafId) { lastTime = 0; rafId = requestAnimationFrame(tick) }
    }

    const deactivate = () => {
      active = false
      pressed = false
      yieldNative = false
      trail.length = 0
      droplets.length = 0
      bursts.length = 0
      if (rafId) cancelAnimationFrame(rafId)
      rafId = null
      lastTime = 0
      ctx.clearRect(0, 0, width, height)
      cursor.classList.remove('is-active', 'is-hovering', 'is-frog', 'is-text', 'is-pressed')
      document.body.classList.remove('has-living-cursor')
    }

    const onMove = (event: PointerEvent) => {
      if ((event.pointerType && event.pointerType !== 'mouse') || !isDesktop() || reducedQuery.matches) {
        if (active) deactivate()
        return
      }
      const now = performance.now()
      const x = event.clientX
      const y = event.clientY
      targetX = x
      targetY = y
      if (!active) {
        active = true
        retX = x
        retY = y
        trail.length = 0
        trail.push({ x, y, t: now })
      } else {
        const prev = trail[trail.length - 1]
        const dist = prev ? Math.hypot(x - prev.x, y - prev.y) : 99
        if (dist >= 2) {
          trail.push({ x, y, t: now })
          if (trail.length > MAX_POINTS) trail.shift()
          if (prev && dist > 14 && droplets.length < 18 && document.body.dataset.pitchDragging !== '1') {
            const angle = Math.atan2(y - prev.y, x - prev.x) + (Math.random() - 0.5) * 1.1
            droplets.push({ x, y, vx: -Math.cos(angle) * (18 + Math.random() * 24), vy: -Math.sin(angle) * (18 + Math.random() * 24), r: 1.8 + Math.random() * 1.6, age: 0, life: 0.34 })
          }
        } else if (prev) {
          prev.t = now
        }
      }
      setContext(event.target)
      wake()
    }

    const onDown = (event: PointerEvent) => {
      if (!active || !isDesktop() || reducedQuery.matches) return
      setContext(event.target)
      if (yieldNative) return
      pressed = true
      cursor.classList.add('is-pressed')
      bursts.push({ x: event.clientX, y: event.clientY, age: 0, life: 0.48, maxR: 28 })
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i) / 6 + 0.35
        const speed = 78 + (i % 2) * 34
        droplets.push({ x: event.clientX, y: event.clientY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 2.2 + (i % 2) * 1.1, age: 0, life: 0.42 })
      }
      wake()
    }

    const onUp = (event: PointerEvent) => {
      pressed = false
      cursor.classList.remove('is-pressed')
      setContext(event.target)
      wake()
    }
    const onResize = () => { resizeCanvas(); if (!isDesktop() && active) deactivate() }
    const onVis = () => { if (document.hidden) deactivate() }
    const onReduced = () => { if (reducedQuery.matches) deactivate() }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointerleave', deactivate)
    window.addEventListener('blur', deactivate)
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVis)
    reducedQuery.addEventListener?.('change', onReduced)

    return () => {
      deactivate()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointerleave', deactivate)
      window.removeEventListener('blur', deactivate)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVis)
      reducedQuery.removeEventListener?.('change', onReduced)
    }
  }, [])

  useEffect(() => {
    const bar = progressBarRef.current
    if (!bar) return undefined
    const reducedQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let rafPending = false

    const computeRatio = () => {
      if (reducedQuery?.matches) return 0
      const candidates = [
        document.querySelector<HTMLElement>('.editor-main'),
        document.querySelector<HTMLElement>('.page-content'),
        document.scrollingElement as HTMLElement | null,
      ]
      for (const el of candidates) {
        if (!el) continue
        const span = el.scrollHeight - el.clientHeight
        if (span > 1) {
          return Math.min(1, Math.max(0, el.scrollTop / span))
        }
      }
      const doc = document.documentElement
      const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight)
      return scrollable > 1 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
    }

    const update = () => {
      rafPending = false
      bar.style.transform = `scaleX(${computeRatio().toFixed(4)})`
    }

    const onScroll = () => {
      if (rafPending) return
      rafPending = true
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(update)
      else update()
    }

    update()
    document.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    reducedQuery?.addEventListener?.('change', update)
    return () => {
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      reducedQuery?.removeEventListener?.('change', update)
    }
  }, [scrollKey])

  useEffect(() => {
    const canvas = particlesCanvasRef.current
    if (!canvas || typeof canvas.getContext !== 'function' || typeof requestAnimationFrame !== 'function') return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    const reducedQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let width = window.innerWidth || 1280
    let height = window.innerHeight || 720
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let rafId: number | null = null
    let lastTime = 0
    let elapsed = 0
    let pointerX = -9999
    let pointerY = -9999
    let pointerActive = false

    const isMobile = () => (window.innerWidth || width) < 768
    const createParticles = (count: number) => Array.from({ length: count }, (_, i) => {
      const kind = i % 3 === 0 ? 'crimson' : 'gold'
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 7,
        vy: -(3.5 + Math.random() * 5.5),
        r: kind === 'gold' ? 1.0 + Math.random() * 1.9 : 0.95 + Math.random() * 1.45,
        phase: Math.random() * Math.PI * 2,
        speed: 0.42 + Math.random() * 0.68,
        alpha: 0.24 + Math.random() * 0.4,
        kind,
        glint: kind === 'gold' && i % 4 === 0,
      }
    })

    let particles = createParticles(isMobile() ? 12 : 22)

    const resize = () => {
      width = window.innerWidth || 1280
      height = window.innerHeight || 720
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const targetCount = isMobile() ? 12 : 22
      if (particles.length !== targetCount) {
        particles = createParticles(targetCount)
      }
    }

    resize()

    const drawDiamond = (x: number, y: number, size: number, rot: number, color: string) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rot)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.34, 0)
      ctx.lineTo(0, size)
      ctx.lineTo(-size * 0.34, 0)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-size, 0)
      ctx.lineTo(0, size * 0.34)
      ctx.lineTo(size, 0)
      ctx.lineTo(0, -size * 0.34)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const step = (now: number) => {
      if (document.hidden || reducedQuery?.matches) {
        rafId = null
        lastTime = 0
        if (reducedQuery?.matches) ctx.clearRect(0, 0, width, height)
        return
      }

      const dt = lastTime ? Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000)) : 0.016
      lastTime = now
      elapsed += dt
      ctx.clearRect(0, 0, width, height)

      const isInk = document.documentElement?.dataset?.theme === 'ink'
      const goldRgb = isInk ? '223, 186, 142' : '198, 156, 109'
      const crimsonRgb = isInk ? '224, 122, 130' : '90, 24, 34'

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        const swayX = Math.sin(elapsed * p.speed + p.phase) * 8
        const thermalY = -5.5 - Math.cos(elapsed * p.speed * 0.7 + p.phase) * 3.0

        if (pointerActive && width > 768) {
          const dx = p.x - pointerX
          const dy = p.y - pointerY
          const distSq = dx * dx + dy * dy
          if (distSq > 1 && distSq < 120 * 120) {
            const dist = Math.sqrt(distSq)
            const falloff = (1 - dist / 120) * 38 * dt
            const nx = dx / dist
            const ny = dy / dist
            p.vx += (nx * 0.62 - ny * 0.78) * falloff
            p.vy += (ny * 0.62 + nx * 0.78) * falloff
          }
        }

        p.vx *= 0.96
        p.vy = p.vy * 0.96 + thermalY * 0.04
        p.vx = Math.max(-38, Math.min(38, p.vx))
        p.vy = Math.max(-38, Math.min(26, p.vy))

        p.x += (p.vx + swayX) * dt
        p.y += p.vy * dt

        if (p.x < -16) p.x = width + 16
        else if (p.x > width + 16) p.x = -16
        if (p.y < -16) p.y = height + 16
        else if (p.y > height + 16) p.y = -16
      }

      if (width > 768) {
        const maxDist = 90
        const maxDistSq = maxDist * maxDist
        const maxLinkAlpha = isInk ? 0.14 : 0.095
        ctx.lineWidth = 0.6
        for (let i = 0; i < particles.length; i++) {
          const a = particles[i]
          for (let j = i + 1; j < particles.length; j++) {
            const b = particles[j]
            const dx = a.x - b.x
            const dy = a.y - b.y
            const d2 = dx * dx + dy * dy
            if (d2 < maxDistSq) {
              const ratio = 1 - Math.sqrt(d2) / maxDist
              const alpha = ratio * ratio * maxLinkAlpha
              ctx.strokeStyle = `rgba(${goldRgb}, ${alpha.toFixed(3)})`
              ctx.beginPath()
              ctx.moveTo(a.x, a.y)
              ctx.lineTo(b.x, b.y)
              ctx.stroke()
            }
          }
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        const pulse = 0.76 + 0.24 * Math.sin(elapsed * 1.4 + p.phase)
        const rgb = p.kind === 'crimson' ? crimsonRgb : goldRgb
        const alpha = p.alpha * pulse * (isInk ? 1.0 : 0.85)

        if (isInk && p.kind === 'gold') {
          const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.5)
          halo.addColorStop(0, `rgba(${goldRgb}, ${(alpha * 0.38).toFixed(3)})`)
          halo.addColorStop(1, `rgba(${goldRgb}, 0)`)
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r * 3.5, 0, Math.PI * 2)
          ctx.fill()
        }

        if (p.glint) {
          drawDiamond(p.x, p.y, p.r * 2.0, elapsed * 0.35 + p.phase, `rgba(${rgb}, ${alpha.toFixed(3)})`)
        } else {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`
          ctx.fill()
        }
      }

      rafId = requestAnimationFrame(step)
    }

    const start = () => {
      if (!rafId && !document.hidden && !reducedQuery?.matches) {
        lastTime = 0
        rafId = requestAnimationFrame(step)
      }
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      pointerX = event.clientX
      pointerY = event.clientY
      pointerActive = true
    }
    const onLeave = () => { pointerActive = false }
    const onVis = () => {
      if (document.hidden) {
        if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
        rafId = null
        lastTime = 0
      } else {
        start()
      }
    }
    const onReduced = () => {
      if (reducedQuery?.matches) {
        if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
        rafId = null
        ctx.clearRect(0, 0, width, height)
      } else {
        start()
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    window.addEventListener('blur', onLeave)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVis)
    reducedQuery?.addEventListener?.('change', onReduced)

    start()

    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
      rafId = null
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('blur', onLeave)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVis)
      reducedQuery?.removeEventListener?.('change', onReduced)
    }
  }, [])

  const frogClasses = [
    'milk-frog-stage',
    frogPhase === 'entering' ? 'is-entering' : '',
    frogPhase === 'leaving' ? 'is-leaving' : '',
    frogPhase === 'squishing' ? 'is-squishing' : '',
    poked ? 'is-poked' : '',
  ].filter(Boolean).join(' ')

  return (
    <>
      <div className="cinema-matte cinema-matte-top" aria-hidden="true" />
      <div className="cinema-matte cinema-matte-bottom" aria-hidden="true" />
      <div className="cinema-progress" id="cinema-progress" aria-hidden="true"><i ref={progressBarRef} /></div>
      <div className="film-grain-layer" aria-hidden="true" />
      <div className="frame-ticks" aria-hidden="true">
        <span className="tick tick-tl" />
        <span className="tick tick-tr" />
        <span className="tick tick-bl" />
        <span className="tick tick-br" />
      </div>
      <div className="ambient-aura" aria-hidden="true">
        <span className="aura-orb aura-orb-gold" />
        <span className="aura-orb aura-orb-crimson" />
      </div>
      <canvas ref={particlesCanvasRef} className="ambient-particles" id="ambient-particles" aria-hidden="true" />
      <div className="gallery-frame-ornaments" aria-hidden="true">
        <span className="frame-rail frame-rail-r"><span className="frame-rail-label">TACTICS // 35MM · PITCH</span></span>
      </div>

      <aside className="corner-utility" aria-label="展厅控制与隐藏彩蛋入口">
        <button
          type="button"
          id="theme-toggle"
          className="theme-toggle"
          aria-pressed={theme === 'ink'}
          aria-label="切换宣纸白与玄墨暗房色调"
          onClick={onToggleTheme}
        >
          <span className="theme-swatch" aria-hidden="true" />
          <span id="theme-label">{theme === 'ink' ? '玄墨' : '宣纸'}</span>
        </button>
        <button
          type="button"
          id="frog-spore"
          className="frog-spore"
          onClick={toggleFrog}
          aria-label="轻触角落里脉动的黄色小生物"
        >
          <span className="spore-halo" aria-hidden="true" />
          <span className="spore-core" aria-hidden="true" />
        </button>
      </aside>

      <canvas ref={canvasRef} className="cursor-trail" id="cursor-trail" aria-hidden="true" />
      <div ref={cursorRef} className="fluid-cursor" id="fluid-cursor" aria-hidden="true">
        <div ref={reticleRef} className="cursor-reticle">
          <span className="reticle-corner rc-tl" />
          <span className="reticle-corner rc-tr" />
          <span className="reticle-corner rc-bl" />
          <span className="reticle-corner rc-br" />
          <span ref={tagRef} className="cursor-tag" id="cursor-tag" />
        </div>
      </div>

      {frogVisible && (
        <aside id="milk-frog-stage" className={frogClasses} aria-label="隐藏生物：奶蛙">
          {speech && <div className="frog-speech" id="frog-speech" role="status" aria-live="polite">{speech}</div>}
          <div className="frog-bubbles" id="frog-bubbles" aria-hidden="true">
            {bubbles.map((b) => (
              <span
                key={b.id}
                className="frog-bubble"
                style={{ width: `${b.size}px`, height: `${b.size}px`, right: `${b.right}px`, ['--drift' as string]: b.drift }}
              />
            ))}
          </div>
          <button type="button" id="frog-close" className="frog-close" onClick={dismissFrog} aria-label="送走奶蛙">×</button>
          <button type="button" ref={frogBtnRef} id="milk-frog-btn" className="milk-frog-btn" onClick={pokeFrog} aria-label="戳一戳黄色奶蛙">
            <svg id="milk-frog-svg" viewBox="0 0 220 240" fill="none" aria-hidden="true">
              <defs>
                <radialGradient id="fbFrogSkinGrad" cx="38%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#F8E77D" />
                  <stop offset="52%" stopColor="#E7C356" />
                  <stop offset="100%" stopColor="#C9993B" />
                </radialGradient>
                <linearGradient id="fbFrogBellyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F3E8CE" />
                  <stop offset="100%" stopColor="#E3D0A8" />
                </linearGradient>
                <linearGradient id="fbFrogWaveArmGrad" x1="0%" y1="50%" x2="100%" y2="15%">
                  <stop offset="0%" stopColor="#E5BF53" />
                  <stop offset="58%" stopColor="#CEAA4D" />
                  <stop offset="82%" stopColor="#7C6F52" />
                  <stop offset="100%" stopColor="#4D4434" />
                </linearGradient>
                <linearGradient id="fbFrogFistArmGrad" x1="0%" y1="20%" x2="100%" y2="60%">
                  <stop offset="0%" stopColor="#E7C356" />
                  <stop offset="55%" stopColor="#CEAA4C" />
                  <stop offset="82%" stopColor="#786B4F" />
                  <stop offset="100%" stopColor="#4C4333" />
                </linearGradient>
                <linearGradient id="fbFrogLegLGrad" x1="65%" y1="0%" x2="25%" y2="100%">
                  <stop offset="0%" stopColor="#DFB74C" />
                  <stop offset="64%" stopColor="#C99C3F" />
                  <stop offset="84%" stopColor="#7A6D50" />
                  <stop offset="100%" stopColor="#4D4434" />
                </linearGradient>
                <linearGradient id="fbFrogLegRGrad" x1="35%" y1="0%" x2="75%" y2="100%">
                  <stop offset="0%" stopColor="#DFB74C" />
                  <stop offset="64%" stopColor="#C99C3F" />
                  <stop offset="84%" stopColor="#7A6D50" />
                  <stop offset="100%" stopColor="#4D4434" />
                </linearGradient>
                <filter id="fbBellySoft" x="-12%" y="-12%" width="124%" height="124%">
                  <feGaussianBlur stdDeviation="2.6" />
                </filter>
              </defs>
              <ellipse cx="106" cy="222" rx="88" ry="11" fill="#3D0E16" fillOpacity="0.16" />
              <g id="frog-wave-arm">
                <path d="M134 94C152 92 170 81 182 70C185 65 186 58 191 57C194 56 196 59 197 62C199 58 202 58 204 61C206 59 209 61 209 65C212 65 213 69 209 74C204 81 196 86 189 87C176 96 156 108 136 112Z" fill="url(#fbFrogWaveArmGrad)" />
              </g>
              <path d="M58 164C39 170 29 188 30 208L16 213C11 215 11 221 18 221L46 221C53 221 56 217 55 210C54 202 56 193 68 186Z" fill="url(#fbFrogLegLGrad)" />
              <path d="M144 164C165 170 175 188 173 208L189 213C195 215 195 221 187 221L157 221C150 221 148 217 149 210C150 202 146 193 134 186Z" fill="url(#fbFrogLegRGrad)" />
              <path d="M90 24C106 24 114 35 114 48C115 62 128 76 142 94C158 115 162 146 149 169C136 191 104 196 74 191C45 186 24 162 24 130C24 101 39 80 51 64C60 52 63 39 70 31C76 26 82 24 90 24Z" fill="url(#fbFrogSkinGrad)" />
              <ellipse cx="98" cy="136" rx="46" ry="48" fill="url(#fbFrogBellyGrad)" filter="url(#fbBellySoft)" />
              <path d="M40 94C27 104 22 122 31 134C40 144 61 139 82 135C89 134 95 130 95 123C95 116 88 113 79 115C69 117 59 117 54 113C50 110 50 102 52 96Z" fill="url(#fbFrogFistArmGrad)" />
              <path d="M84 117C89 117 93 120 93 125C93 130 88 133 82 133" stroke="#3F372A" strokeWidth="1.4" strokeOpacity="0.45" strokeLinecap="round" />
              <g id="frog-eye-l">
                <ellipse cx="79" cy="44" rx="7.6" ry="8.2" fill="#9BB69A" stroke="#7A8F77" strokeWidth="1" />
                <g ref={pupilLRef} id="frog-pupil-l">
                  <circle cx="80" cy="44" r="4.8" fill="#111214" />
                  <circle cx="81.6" cy="42.1" r="1.4" fill="#FFFDF7" />
                </g>
                <path id="frog-squint-l" className="frog-squint" d="M74 44.5Q79.5 39.5 85 44.5" stroke="#5A482B" strokeWidth="2" strokeLinecap="round" />
              </g>
              <g id="frog-eye-r">
                <ellipse cx="109" cy="43" rx="6.2" ry="7.6" fill="#95B094" stroke="#768B73" strokeWidth="1" />
                <g ref={pupilRRef} id="frog-pupil-r">
                  <circle cx="110.4" cy="43" r="4.4" fill="#111214" />
                  <circle cx="111.5" cy="41.2" r="1.2" fill="#FFFDF7" />
                </g>
                <path id="frog-squint-r" className="frog-squint" d="M104.5 43.5Q109.5 38.8 114.2 43.5" stroke="#5A482B" strokeWidth="2" strokeLinecap="round" />
              </g>
              <path id="frog-mouth-rest" d="M87 57Q97 57.5 106 56" stroke="#5A482B" strokeWidth="2" strokeLinecap="round" />
              <ellipse id="frog-mouth-happy" className="frog-mouth-happy" cx="96" cy="58" rx="6" ry="3.6" fill="#A64B55" stroke="#5A482B" strokeWidth="1.4" />
            </svg>
          </button>
        </aside>
      )}
    </>
  )
}
