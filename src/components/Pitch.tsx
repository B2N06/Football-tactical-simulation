import { useEffect, useRef } from 'react'
import type { HeatmapGrid } from '../engine/resultAnalytics'
import type { PlayerTacticalProfile, SimulationAction, TeamSide, Vec2 } from '../types'

export interface PitchPassLink {
  from: Vec2
  to: Vec2
  count: number
  successRate: number
}

export interface PitchShotMarker {
  id: string
  x: number
  y: number
  xg?: number
  goal: boolean
  side: TeamSide
}

interface PitchProps {
  home: PlayerTacticalProfile[]
  away: PlayerTacticalProfile[]
  selectedId?: string
  onSelect?: (id: string) => void
  onMove?: (id: string, point: Vec2) => void
  onMoveStart?: () => void
  onMoveEnd?: () => void
  startingBall?: Vec2
  onMoveBall?: (point: Vec2) => void
  heatmapGrid?: HeatmapGrid | null
  passLinks?: PitchPassLink[]
  shotMarkers?: PitchShotMarker[]
  actions?: SimulationAction[]
  step?: number
  compact?: boolean
}

const toPercent = (point: Vec2) => ({ left: `${(point.x / 105) * 100}%`, top: `${(point.y / 68) * 100}%` })
const clampPoint = (x: number, y: number): Vec2 => ({
  x: Number(Math.max(0, Math.min(105, x)).toFixed(2)),
  y: Number(Math.max(0, Math.min(68, y)).toFixed(2)),
})

export function Pitch({
  home,
  away,
  selectedId,
  onSelect,
  onMove,
  onMoveStart,
  onMoveEnd,
  startingBall,
  onMoveBall,
  heatmapGrid,
  passLinks = [],
  shotMarkers = [],
  actions = [],
  step = actions.length - 1,
  compact = false,
}: PitchProps) {
  const dragState = useRef<{ id: string; pointerId: number; startX: number; startY: number; moved: boolean } | null>(null)
  const ballDragState = useRef<{ pointerId: number; startX: number; startY: number; moved: boolean } | null>(null)

  useEffect(() => () => {
    delete document.body.dataset.pitchDragging
  }, [])

  const players = [...home, ...away]
  const visibleActions = actions.slice(0, step + 1)
  const latestPositions = new Map<string, Vec2>()
  for (const action of visibleActions) {
    latestPositions.set(action.playerId, action.start)
    if (action.targetPlayerId && action.success) latestPositions.set(action.targetPlayerId, action.end)
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (!onMove) return
    dragState.current = { id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }
    document.body.dataset.pitchDragging = '1'
    onMoveStart?.()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    const drag = dragState.current
    if (!onMove || !drag || drag.id !== id || drag.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return
    drag.moved = true
    const pitch = event.currentTarget.parentElement!.getBoundingClientRect()
    onMove(id, clampPoint(((event.clientX - pitch.left) / pitch.width) * 105, ((event.clientY - pitch.top) / pitch.height) * 68))
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    const drag = dragState.current
    dragState.current = null
    delete document.body.dataset.pitchDragging
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    onMoveEnd?.()
    if (!onMove || !drag || drag.id !== id || !drag.moved) return
  }

  const handlePlayerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, player: PlayerTacticalProfile) => {
    if (!onMove) return
    const delta = event.shiftKey ? 4 : 1.5
    let dx = 0
    let dy = 0
    if (event.key === 'ArrowLeft') dx = -delta
    else if (event.key === 'ArrowRight') dx = delta
    else if (event.key === 'ArrowUp') dy = -delta
    else if (event.key === 'ArrowDown') dy = delta
    else return
    event.preventDefault()
    onMoveStart?.()
    onMove(player.playerId, clampPoint(player.anchor.x + dx, player.anchor.y + dy))
    onMoveEnd?.()
  }

  const handleBallDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!onMoveBall) return
    ballDragState.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }
    document.body.dataset.pitchDragging = '1'
    onMoveStart?.()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleBallMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = ballDragState.current
    if (!onMoveBall || !drag || drag.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 3) return
    drag.moved = true
    const pitch = event.currentTarget.parentElement!.getBoundingClientRect()
    onMoveBall(clampPoint(((event.clientX - pitch.left) / pitch.width) * 105, ((event.clientY - pitch.top) / pitch.height) * 68))
  }

  const handleBallUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    ballDragState.current = null
    delete document.body.dataset.pitchDragging
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    onMoveEnd?.()
  }

  const maxPassCount = Math.max(1, ...passLinks.map((link) => link.count))

  return (
    <div className={`pitch ${compact ? 'pitch--compact' : ''}`} onDragOver={(event) => event.preventDefault()}>
      <div className="pitch__stripe pitch__stripe--1" /><div className="pitch__stripe pitch__stripe--2" /><div className="pitch__stripe pitch__stripe--3" /><div className="pitch__stripe pitch__stripe--4" />
      <div className="pitch__boundary" /><div className="pitch__half" /><div className="pitch__circle" /><div className="pitch__spot" />
      <div className="pitch__box pitch__box--left" /><div className="pitch__six pitch__six--left" /><div className="pitch__goal pitch__goal--left" />
      <div className="pitch__box pitch__box--right" /><div className="pitch__six pitch__six--right" /><div className="pitch__goal pitch__goal--right" />

      <svg className="pitch__trails" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <marker id="pitchArrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="currentColor" />
          </marker>
        </defs>
        {heatmapGrid && heatmapGrid.cells.map((cell) => (
          cell.count > 0 ? (
            <rect
              key={`${cell.col}-${cell.row}`}
              x={(cell.col * 105) / heatmapGrid.cols}
              y={(cell.row * 68) / heatmapGrid.rows}
              width={105 / heatmapGrid.cols}
              height={68 / heatmapGrid.rows}
              className="pitch-heatmap-cell"
              style={{ opacity: Math.min(0.62, 0.08 + cell.intensity * 0.54) }}
            />
          ) : null
        ))}
        {passLinks.map((link, index) => {
          const width = 0.25 + (link.count / maxPassCount) * 0.85
          return (
            <line
              key={`link-${index}`}
              x1={link.from.x}
              y1={link.from.y}
              x2={link.to.x}
              y2={link.to.y}
              strokeWidth={width}
              markerEnd="url(#pitchArrow)"
              className="pitch-pass-link"
            />
          )
        })}
        {shotMarkers.map((shot) => {
          const radius = typeof shot.xg === 'number' ? 0.75 + Math.min(1.8, Math.sqrt(shot.xg) * 2.2) : 0.95
          return (
            <circle
              key={shot.id}
              cx={shot.x}
              cy={shot.y}
              r={radius}
              className={`pitch-shot-dot ${shot.goal ? 'is-goal' : ''} ${shot.xg === undefined ? 'is-unknown' : ''}`}
            />
          )
        })}
        {visibleActions.map((action, index) => (
          <g key={`${action.index}-${index}`}>
            <line
              x1={action.start.x}
              y1={action.start.y}
              x2={action.end.x}
              y2={action.end.y}
              markerEnd="url(#pitchArrow)"
              className={`trail trail--${action.kind} ${action.success ? '' : 'trail--failed'}`}
            />
            <circle cx={action.end.x} cy={action.end.y} r=".6" className={action.success ? 'trail-dot' : 'trail-dot trail-dot--failed'} />
          </g>
        ))}
      </svg>

      {players.map((player) => {
        const point = latestPositions.get(player.playerId) ?? player.anchor
        const side: TeamSide = player.side
        return (
          <button
            type="button"
            key={player.playerId}
            data-player-id={player.playerId}
            aria-label={`选择 ${player.name}，${player.position}`}
            aria-pressed={selectedId === player.playerId}
            onPointerDown={(event) => handlePointerDown(event, player.playerId)}
            onPointerMove={(event) => handlePointerMove(event, player.playerId)}
            onPointerUp={(event) => handlePointerUp(event, player.playerId)}
            onPointerCancel={() => { dragState.current = null; delete document.body.dataset.pitchDragging; onMoveEnd?.() }}
            onKeyDown={(event) => handlePlayerKeyDown(event, player)}
            onClick={() => onSelect?.(player.playerId)}
            className={`pitch-player pitch-player--${side} ${selectedId === player.playerId ? 'is-selected' : ''}`}
            style={toPercent(point)}
            title={`${player.name} · ${player.role}`}
          >
            <span>{player.shirtNumber}</span>
            <small>{player.name.split(' ').at(-1)}</small>
          </button>
        )
      })}

      {startingBall && onMoveBall && visibleActions.length === 0 && (
        <button
          type="button"
          className="pitch-ball pitch-ball--draggable"
          style={toPercent(startingBall)}
          aria-label="拖动起始球位置"
          title={`起始球位 (${startingBall.x.toFixed(1)}, ${startingBall.y.toFixed(1)})`}
          onPointerDown={handleBallDown}
          onPointerMove={handleBallMove}
          onPointerUp={handleBallUp}
          onPointerCancel={() => { ballDragState.current = null; delete document.body.dataset.pitchDragging; onMoveEnd?.() }}
        />
      )}

      {visibleActions.length > 0 && <div className="pitch-ball" style={toPercent(visibleActions.at(-1)!.end)} />}
    </div>
  )
}
