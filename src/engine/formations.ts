import type { PlayerTacticalProfile, TeamSide, Vec2 } from '../types'
import { flipPoint } from './coordinates'
import { getTacticalPositionGroup } from './playerInstructions'

export type FormationId = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '3-4-2-1' | '4-1-4-1' | '5-3-2'
export type BallZonePresetId = 'build-up' | 'midfield' | 'final-third'

type LineBucket = 'gk' | 'def' | 'mid' | 'fwd'

interface FormationSlot {
  bucket: LineBucket
  anchor: Vec2
}

export const FORMATION_PRESETS: Record<FormationId, { label: string; slots: FormationSlot[] }> = {
  '4-3-3': {
    label: '4-3-3',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 23, y: 58 } },
      { bucket: 'def', anchor: { x: 19, y: 41 } },
      { bucket: 'def', anchor: { x: 19, y: 27 } },
      { bucket: 'def', anchor: { x: 23, y: 10 } },
      { bucket: 'mid', anchor: { x: 36, y: 34 } },
      { bucket: 'mid', anchor: { x: 49, y: 44 } },
      { bucket: 'mid', anchor: { x: 56, y: 24 } },
      { bucket: 'fwd', anchor: { x: 65, y: 58 } },
      { bucket: 'fwd', anchor: { x: 66, y: 10 } },
      { bucket: 'fwd', anchor: { x: 77, y: 34 } },
    ],
  },
  '4-2-3-1': {
    label: '4-2-3-1',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 22, y: 58 } },
      { bucket: 'def', anchor: { x: 18, y: 41 } },
      { bucket: 'def', anchor: { x: 18, y: 27 } },
      { bucket: 'def', anchor: { x: 22, y: 10 } },
      { bucket: 'mid', anchor: { x: 37, y: 42 } },
      { bucket: 'mid', anchor: { x: 37, y: 26 } },
      { bucket: 'mid', anchor: { x: 58, y: 34 } },
      { bucket: 'fwd', anchor: { x: 59, y: 57 } },
      { bucket: 'fwd', anchor: { x: 59, y: 11 } },
      { bucket: 'fwd', anchor: { x: 78, y: 34 } },
    ],
  },
  '3-5-2': {
    label: '3-5-2',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 20, y: 48 } },
      { bucket: 'def', anchor: { x: 18, y: 34 } },
      { bucket: 'def', anchor: { x: 20, y: 20 } },
      { bucket: 'mid', anchor: { x: 46, y: 60 } },
      { bucket: 'mid', anchor: { x: 46, y: 8 } },
      { bucket: 'mid', anchor: { x: 38, y: 34 } },
      { bucket: 'mid', anchor: { x: 52, y: 44 } },
      { bucket: 'mid', anchor: { x: 52, y: 24 } },
      { bucket: 'fwd', anchor: { x: 74, y: 43 } },
      { bucket: 'fwd', anchor: { x: 74, y: 25 } },
    ],
  },
  '4-4-2': {
    label: '4-4-2',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 22, y: 58 } },
      { bucket: 'def', anchor: { x: 18, y: 41 } },
      { bucket: 'def', anchor: { x: 18, y: 27 } },
      { bucket: 'def', anchor: { x: 22, y: 10 } },
      { bucket: 'mid', anchor: { x: 47, y: 58 } },
      { bucket: 'mid', anchor: { x: 45, y: 41 } },
      { bucket: 'mid', anchor: { x: 45, y: 27 } },
      { bucket: 'mid', anchor: { x: 47, y: 10 } },
      { bucket: 'fwd', anchor: { x: 75, y: 42 } },
      { bucket: 'fwd', anchor: { x: 75, y: 26 } },
    ],
  },
  '3-4-2-1': {
    label: '3-4-2-1',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 20, y: 48 } },
      { bucket: 'def', anchor: { x: 18, y: 34 } },
      { bucket: 'def', anchor: { x: 20, y: 20 } },
      { bucket: 'mid', anchor: { x: 48, y: 60 } },
      { bucket: 'mid', anchor: { x: 48, y: 8 } },
      { bucket: 'mid', anchor: { x: 38, y: 41 } },
      { bucket: 'mid', anchor: { x: 38, y: 27 } },
      { bucket: 'fwd', anchor: { x: 62, y: 47 } },
      { bucket: 'fwd', anchor: { x: 62, y: 21 } },
      { bucket: 'fwd', anchor: { x: 78, y: 34 } },
    ],
  },
  '4-1-4-1': {
    label: '4-1-4-1',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 22, y: 58 } },
      { bucket: 'def', anchor: { x: 18, y: 41 } },
      { bucket: 'def', anchor: { x: 18, y: 27 } },
      { bucket: 'def', anchor: { x: 22, y: 10 } },
      { bucket: 'mid', anchor: { x: 34, y: 34 } },
      { bucket: 'mid', anchor: { x: 52, y: 58 } },
      { bucket: 'mid', anchor: { x: 50, y: 42 } },
      { bucket: 'mid', anchor: { x: 50, y: 26 } },
      { bucket: 'mid', anchor: { x: 52, y: 10 } },
      { bucket: 'fwd', anchor: { x: 78, y: 34 } },
    ],
  },
  '5-3-2': {
    label: '5-3-2',
    slots: [
      { bucket: 'gk', anchor: { x: 6, y: 34 } },
      { bucket: 'def', anchor: { x: 32, y: 60 } },
      { bucket: 'def', anchor: { x: 20, y: 47 } },
      { bucket: 'def', anchor: { x: 18, y: 34 } },
      { bucket: 'def', anchor: { x: 20, y: 21 } },
      { bucket: 'def', anchor: { x: 32, y: 8 } },
      { bucket: 'mid', anchor: { x: 42, y: 34 } },
      { bucket: 'mid', anchor: { x: 51, y: 45 } },
      { bucket: 'mid', anchor: { x: 51, y: 23 } },
      { bucket: 'fwd', anchor: { x: 75, y: 42 } },
      { bucket: 'fwd', anchor: { x: 75, y: 26 } },
    ],
  },
}

export const STARTING_BALL_PRESETS: Array<{ id: BallZonePresetId; label: string; homePoint: Vec2 }> = [
  { id: 'build-up', label: '后场组织', homePoint: { x: 18, y: 34 } },
  { id: 'midfield', label: '中场推进', homePoint: { x: 48, y: 34 } },
  { id: 'final-third', label: '前场压迫', homePoint: { x: 74, y: 34 } },
]

export function startingBallForPreset(presetId: BallZonePresetId, side: TeamSide): Vec2 {
  const preset = STARTING_BALL_PRESETS.find((item) => item.id === presetId) ?? STARTING_BALL_PRESETS[0]
  return side === 'home' ? { ...preset.homePoint } : flipPoint(preset.homePoint)
}

function bucketForPlayer(player: PlayerTacticalProfile): LineBucket {
  const group = getTacticalPositionGroup(player)
  if (group === 'goalkeeper') return 'gk'
  if (group === 'centralDefender' || group === 'fullBack') return 'def'
  if (group === 'defensiveMidfield' || group === 'centralMidfield' || group === 'attackingMidfield') return 'mid'
  if (group === 'winger' || group === 'striker') return 'fwd'
  return player.anchor.x < 32 ? 'def' : player.anchor.x < 60 ? 'mid' : 'fwd'
}

function slotSideBias(y: number): 'left' | 'right' | 'center' {
  if (y < 24) return 'left'
  if (y > 44) return 'right'
  return 'center'
}

function playerSideBias(player: PlayerTacticalProfile): 'left' | 'right' | 'center' {
  const text = `${player.position} ${player.role}`.toLowerCase()
  if (text.includes('左') || /\blb\b|\blwb\b|\blw\b|\blm\b|\bleft\b/.test(text)) return 'left'
  if (text.includes('右') || /\brb\b|\brwb\b|\brw\b|\brm\b|\bright\b/.test(text)) return 'right'
  return 'center'
}

export function applyFormationToSide(
  players: PlayerTacticalProfile[],
  side: TeamSide,
  formation: FormationId,
): PlayerTacticalProfile[] {
  const slots = FORMATION_PRESETS[formation].slots
  const pool = players.map((player) => ({
    player,
    bucket: bucketForPlayer(player),
    group: getTacticalPositionGroup(player),
    flank: playerSideBias(player),
  }))
  const slotAnchors: Array<Vec2 | undefined> = Array(slots.length).fill(undefined)
  const updatedById = new Map<string, Vec2>()

  const scoreCandidate = (slot: FormationSlot, candidate: (typeof pool)[number]): number => {
    const slotFlank = slotSideBias(slot.anchor.y)
    let score = 0
    if (candidate.bucket === slot.bucket) score += 20
    if (slot.bucket === 'def' && slotFlank !== 'center' && candidate.group === 'fullBack') score += 6
    if (slot.bucket === 'def' && slotFlank === 'center' && candidate.group === 'centralDefender') score += 6
    if (slot.bucket === 'mid' && slotFlank !== 'center' && (candidate.group === 'winger' || candidate.group === 'fullBack')) score += 6
    if (slot.bucket === 'mid' && slotFlank === 'center' && ['defensiveMidfield', 'centralMidfield', 'attackingMidfield'].includes(candidate.group)) score += 6
    if (slot.bucket === 'fwd' && candidate.group === 'striker') score += slotFlank === 'center' ? 8 : 5
    if (slot.bucket === 'fwd' && slotFlank !== 'center' && candidate.group === 'winger') score += 6
    if (slotFlank !== 'center' && candidate.flank === slotFlank) score += 7
    if (slotFlank === 'center' && candidate.flank === 'center') score += 4
    return score
  }

  // Pass 1: assign exact bucket matches (center spine prioritized before flanks inside each bucket)
  const pass1Order = slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => {
      const aCenter = slotSideBias(a.slot.anchor.y) === 'center' ? 0 : 1
      const bCenter = slotSideBias(b.slot.anchor.y) === 'center' ? 0 : 1
      return aCenter - bCenter
    })

  for (const { slot, index } of pass1Order) {
    let bestIndex = -1
    let bestScore = -1
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i]
      if (candidate.bucket !== slot.bucket) continue
      const score = scoreCandidate(slot, candidate)
      if (score > bestScore) {
        bestScore = score
        bestIndex = i
      }
    }
    if (bestIndex >= 0) {
      const chosen = pool.splice(bestIndex, 1)[0]
      slotAnchors[index] = slot.anchor
      updatedById.set(chosen.player.playerId, side === 'home' ? { ...slot.anchor } : flipPoint(slot.anchor))
    }
  }

  // Pass 2: fill any remaining slots from leftover outfield players (or GK fallback)
  for (let index = 0; index < slots.length; index++) {
    if (slotAnchors[index] || !pool.length) continue
    const slot = slots[index]
    let bestIndex = -1
    let bestScore = -1
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i]
      if (slot.bucket !== 'gk' && candidate.bucket === 'gk') continue
      const score = scoreCandidate(slot, candidate)
      if (score > bestScore) {
        bestScore = score
        bestIndex = i
      }
    }
    if (bestIndex < 0) bestIndex = 0
    const chosen = pool.splice(bestIndex, 1)[0]
    updatedById.set(chosen.player.playerId, side === 'home' ? { ...slot.anchor } : flipPoint(slot.anchor))
  }

  return players.map((player) => {
    const anchor = updatedById.get(player.playerId)
    return anchor ? { ...player, anchor } : player
  })
}
