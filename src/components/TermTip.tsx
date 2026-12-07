import { useEffect, useId, useRef, useState } from 'react'
import { GLOSSARY_TERMS } from '../engine/tacticalPresets'

export function TermTip({
  term,
  align = 'center',
}: {
  term: keyof typeof GLOSSARY_TERMS
  align?: 'center' | 'right' | 'left'
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const popoverId = useId()
  const item = GLOSSARY_TERMS[term]

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <span ref={rootRef} className={`term-tip term-tip--${align}`}>
      <button
        type="button"
        className={`term-tip__btn ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`解释术语：${item.label}`}
        onClick={(event) => {
          event.stopPropagation()
          setOpen((prev) => !prev)
        }}
      >
        ?
      </button>
      {open && (
        <span id={popoverId} className="term-tip__popover" role="note">
          <b>{item.label}</b>
          <small>{item.summary}</small>
        </span>
      )}
    </span>
  )
}
