import { useEffect, useMemo, useRef } from 'react'
import { clamp, distance } from '../engine/coordinates'
import { getTacticalPositionGroup } from '../engine/playerInstructions'
import type { HeatmapGrid } from '../engine/resultAnalytics'
import { computeRunVector, computeTeamGeometry } from '../engine/tacticalPresets'
import type { EventKind, PlayerTacticalProfile, SimulationAction, TeamSide, TeamTactics, Vec2 } from '../types'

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

export interface PitchHighlightedEvent {
  start: Vec2
  end?: Vec2
  kind: EventKind
  outcome?: 'success' | 'failure'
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
  showTacticalZones?: boolean
  showRunVectors?: boolean
  showBaselineGhost?: boolean
  showFormationLines?: boolean
  baselinePlayers?: PlayerTacticalProfile[]
  homeTactics?: TeamTactics
  awayTactics?: TeamTactics
  activeSide?: TeamSide
  highlightedEvent?: PitchHighlightedEvent | null
}

const toPercent = (point: Vec2) => ({ left: `${(point.x / 105) * 100}%`, top: `${(point.y / 68) * 100}%` })
const clampPoint = (x: number, y: number): Vec2 => ({
  x: Number(clamp(x, 0, 105).toFixed(2)),
  y: Number(clamp(y, 0, 68).toFixed(2)),
})

function shortenSegment(from: Vec2, to: Vec2, trimMeters: number): Vec2 {
  const len = distance(from, to)
  if (len <= trimMeters + 1.5) return to
  const ratio = (len - trimMeters) / len
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
  }
}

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
  showTacticalZones = false,
  showRunVectors = false,
  showBaselineGhost = false,
  showFormationLines = false,
  baselinePlayers,
  homeTactics,
  awayTactics,
  activeSide = 'home',
  highlightedEvent,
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
    const pitch = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!pitch || pitch.width <= 0 || pitch.height <= 0) return
    drag.moved = true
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

  const arrowDelta = (event: React.KeyboardEvent<HTMLButtonElement>): Vec2 | null => {
    const delta = event.shiftKey ? 4 : 1.5
    if (event.key === 'ArrowLeft') return { x: -delta, y: 0 }
    if (event.key === 'ArrowRight') return { x: delta, y: 0 }
    if (event.key === 'ArrowUp') return { x: 0, y: -delta }
    if (event.key === 'ArrowDown') return { x: 0, y: delta }
    return null
  }

  const handlePlayerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, player: PlayerTacticalProfile) => {
    if (!onMove) return
    const offset = arrowDelta(event)
    if (!offset) return
    event.preventDefault()
    onMoveStart?.()
    onMove(player.playerId, clampPoint(player.anchor.x + offset.x, player.anchor.y + offset.y))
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
    const pitch = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!pitch || pitch.width <= 0 || pitch.height <= 0) return
    drag.moved = true
    onMoveBall(clampPoint(((event.clientX - pitch.left) / pitch.width) * 105, ((event.clientY - pitch.top) / pitch.height) * 68))
  }

  const handleBallUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    ballDragState.current = null
    delete document.body.dataset.pitchDragging
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    onMoveEnd?.()
  }

  const handleBallKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!onMoveBall || !startingBall) return
    const offset = arrowDelta(event)
    if (!offset) return
    event.preventDefault()
    onMoveStart?.()
    onMoveBall(clampPoint(startingBall.x + offset.x, startingBall.y + offset.y))
    onMoveEnd?.()
  }

  const maxPassCount = Math.max(1, ...passLinks.map((link) => link.count))
  const activeTactics = activeSide === 'home' ? homeTactics : awayTactics
  const activePlayers = activeSide === 'home' ? home : away
  const activeGeometry = useMemo(
    () => (showFormationLines && activeTactics ? computeTeamGeometry(activePlayers, activeTactics, activeSide) : null),
    [showFormationLines, activePlayers, activeTactics, activeSide],
  )
  const baselineById = useMemo(
    () => new Map((baselinePlayers ?? []).map((player) => [player.playerId, player])),
    [baselinePlayers],
  )
  const runVectors = useMemo(() => {
    if (!showRunVectors || visibleActions.length > 0 || !activeTactics) return []
    const ball = startingBall ?? { x: 52.5, y: 34 }
    return activePlayers
      .filter((player) => getTacticalPositionGroup(player) !== 'goalkeeper')
      .map((player) => ({
        player,
        vector: computeRunVector(player, activeTactics, ball),
      }))
      .filter((item) => item.vector.length >= 1.2)
  }, [showRunVectors, visibleActions.length, activePlayers, activeTactics, startingBall])

  const isAwayView = activeSide === 'away'

  return (
    <div className="pitch">
      <div className="pitch__stripe pitch__stripe--1" /><div className="pitch__stripe pitch__stripe--2" /><div className="pitch__stripe pitch__stripe--3" /><div className="pitch__stripe pitch__stripe--4" />
      <div className="pitch__boundary" /><div className="pitch__half" /><div className="pitch__circle" /><div className="pitch__spot" />
      <div className="pitch__box pitch__box--left" /><div className="pitch__six pitch__six--left" /><div className="pitch__goal pitch__goal--left" />
      <div className="pitch__box pitch__box--right" /><div className="pitch__six pitch__six--right" /><div className="pitch__goal pitch__goal--right" />

      <svg className="pitch__trails" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <marker id="pitchArrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="var(--ink, #1F1A1C)" />
          </marker>
          <marker id="pitchArrowCarry" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="var(--blue, #3C5D73)" />
          </marker>
          <marker id="pitchArrowShot" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="var(--gold, #C69C6D)" />
          </marker>
          <marker id="pitchArrowFailed" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="var(--red, #9E2631)" />
          </marker>
          <marker id="pitchArrowPassHigh" markerWidth="3.6" markerHeight="3.6" refX="2.8" refY="1.8" orient="auto">
            <path d="M0,0 L3.6,1.8 L0,3.6 Z" fill="var(--green, #2F5D4E)" />
          </marker>
          <marker id="pitchArrowPassMid" markerWidth="3.6" markerHeight="3.6" refX="2.8" refY="1.8" orient="auto">
            <path d="M0,0 L3.6,1.8 L0,3.6 Z" fill="var(--gold-ink, #7D572B)" />
          </marker>
          <marker id="pitchArrowPassLow" markerWidth="3.6" markerHeight="3.6" refX="2.8" refY="1.8" orient="auto">
            <path d="M0,0 L3.6,1.8 L0,3.6 Z" fill="var(--red, #9E2631)" />
          </marker>
          <marker id="pitchArrowHighlight" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 Z" fill="var(--accent-ink, #5A1822)" />
          </marker>
          <marker id="pitchRunArrow" markerWidth="3.5" markerHeight="3.5" refX="2.8" refY="1.75" orient="auto">
            <path d="M0,0 L3.5,1.75 L0,3.5 Z" fill="var(--gold, #C69C6D)" />
          </marker>
        </defs>
        {showTacticalZones && (
          <g className="pitch-zones-layer">
            <line x1="35" y1="0" x2="35" y2="68" className="pitch-zone-line" />
            <line x1="70" y1="0" x2="70" y2="68" className="pitch-zone-line" />
            <line x1="0" y1="13.84" x2="105" y2="13.84" className="pitch-zone-line" />
            <line x1="0" y1="24" x2="105" y2="24" className="pitch-zone-line pitch-zone-line--soft" />
            <line x1="0" y1="44" x2="105" y2="44" className="pitch-zone-line pitch-zone-line--soft" />
            <line x1="0" y1="54.16" x2="105" y2="54.16" className="pitch-zone-line" />
            <text x="17.5" y="5.2" textAnchor="middle" className="pitch-zone-label">{isAwayView ? '进攻三区 ←' : '→ 后场三区'}</text>
            <text x="52.5" y="5.2" textAnchor="middle" className="pitch-zone-label">中场三区</text>
            <text x="87.5" y="5.2" textAnchor="middle" className="pitch-zone-label">{isAwayView ? '后场三区 ←' : '进攻三区'}</text>
            <text x={isAwayView ? 99 : 13.5} y="10.4" textAnchor={isAwayView ? 'end' : 'start'} className="pitch-zone-label">{isAwayView ? '右路' : '左路'}</text>
            <text x={isAwayView ? 99 : 13.5} y="20.2" textAnchor={isAwayView ? 'end' : 'start'} className="pitch-zone-label">{isAwayView ? '右肋' : '左肋'}</text>
            <text x={isAwayView ? 99 : 13.5} y="35.2" textAnchor={isAwayView ? 'end' : 'start'} className="pitch-zone-label">中路</text>
            <text x={isAwayView ? 99 : 13.5} y="50.4" textAnchor={isAwayView ? 'end' : 'start'} className="pitch-zone-label">{isAwayView ? '左肋' : '右肋'}</text>
            <text x={isAwayView ? 99 : 13.5} y="60.4" textAnchor={isAwayView ? 'end' : 'start'} className="pitch-zone-label">{isAwayView ? '左路' : '右路'}</text>
          </g>
        )}
        {activeGeometry && (
          <g className="pitch-lines-layer">
            <line x1={activeGeometry.defensiveLineX} y1="2.2" x2={activeGeometry.defensiveLineX} y2="65.8" className="pitch-def-line" />
            <line x1={activeGeometry.attackingLineX} y1="2.2" x2={activeGeometry.attackingLineX} y2="65.8" className="pitch-att-line" />
          </g>
        )}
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
        {showBaselineGhost && visibleActions.length === 0 && players.map((player) => {
          const base = baselineById.get(player.playerId)
          if (!base || distance(base.anchor, player.anchor) <= 0.8) return null
          return (
            <g key={`ghost-${player.playerId}`}>
              <line x1={base.anchor.x} y1={base.anchor.y} x2={player.anchor.x} y2={player.anchor.y} className="pitch-ghost-link" />
              <circle cx={base.anchor.x} cy={base.anchor.y} r="1.45" className="pitch-ghost" />
            </g>
          )
        })}
        {runVectors.map(({ player, vector }) => {
          const isSel = selectedId === player.playerId
          return (
            <line
              key={`run-${player.playerId}`}
              x1={vector.from.x}
              y1={vector.from.y}
              x2={vector.to.x}
              y2={vector.to.y}
              markerEnd="url(#pitchRunArrow)"
              className={`pitch-run-vector ${isSel ? 'is-selected' : ''}`}
            />
          )
        })}
        {passLinks.map((link, index) => {
          const width = 0.25 + (link.count / maxPassCount) * 0.85
          const tier = link.successRate >= 0.8 ? 'is-high' : link.successRate >= 0.6 ? 'is-mid' : 'is-low'
          const markerId = tier === 'is-high' ? 'pitchArrowPassHigh' : tier === 'is-mid' ? 'pitchArrowPassMid' : 'pitchArrowPassLow'
          const endPoint = shortenSegment(link.from, link.to, 2.3)
          return (
            <line
              key={`link-${index}`}
              x1={link.from.x}
              y1={link.from.y}
              x2={endPoint.x}
              y2={endPoint.y}
              strokeWidth={width}
              markerEnd={`url(#${markerId})`}
              className={`pitch-pass-link ${tier}`}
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
              className={`pitch-shot-dot is-${shot.side} ${shot.goal ? 'is-goal' : ''} ${shot.xg === undefined ? 'is-unknown' : ''}`}
            />
          )
        })}
        {highlightedEvent && (
          <g className="pitch-event-highlight">
            <circle cx={highlightedEvent.start.x} cy={highlightedEvent.start.y} r="2.2" className="pitch-event-ring" />
            {highlightedEvent.end && (
              <>
                <line
                  x1={highlightedEvent.start.x}
                  y1={highlightedEvent.start.y}
                  x2={highlightedEvent.end.x}
                  y2={highlightedEvent.end.y}
                  markerEnd={highlightedEvent.outcome === 'failure' ? 'url(#pitchArrowFailed)' : 'url(#pitchArrowHighlight)'}
                  className={`pitch-event-line ${highlightedEvent.outcome === 'failure' ? 'is-failed' : ''}`}
                />
                <circle cx={highlightedEvent.end.x} cy={highlightedEvent.end.y} r="0.95" className="pitch-event-end" />
              </>
            )}
          </g>
        )}
        {visibleActions.map((action, index) => {
          const marker = !action.success
            ? 'pitchArrowFailed'
            : action.kind === 'carry'
              ? 'pitchArrowCarry'
              : action.kind === 'shot'
                ? 'pitchArrowShot'
                : 'pitchArrow'
          return (
            <g key={`${action.index}-${index}`}>
              <line
                x1={action.start.x}
                y1={action.start.y}
                x2={action.end.x}
                y2={action.end.y}
                markerEnd={`url(#${marker})`}
                className={`trail trail--${action.kind} ${action.success ? '' : 'trail--failed'}`}
              />
              <circle cx={action.end.x} cy={action.end.y} r=".6" className={action.success ? 'trail-dot' : 'trail-dot trail-dot--failed'} />
            </g>
          )
        })}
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
          onKeyDown={handleBallKeyDown}
        />
      )}

      {visibleActions.length > 0 && <div className="pitch-ball" style={toPercent(visibleActions.at(-1)!.end)} />}
    </div>
  )
}
