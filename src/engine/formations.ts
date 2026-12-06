import type { PlayerTacticalProfile, TeamSide, Vec2 } from '../types'
import { getTacticalPositionGroup } from './playerInstructions'

export type FormationId = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2'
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
}

export const STARTING_BALL_PRESETS: Array<{ id: BallZonePresetId; label: string; homePoint: Vec2 }> = [
  { id: 'build-up', label: '后场组织', homePoint: { x: 18, y: 34 } },
  { id: 'midfield', label: '中场推进', homePoint: { x: 48, y: 34 } },
  { id: 'final-third', label: '前场压迫', homePoint: { x: 74, y: 34 } },
]

export function startingBallForPreset(presetId: BallZonePresetId, side: TeamSide): Vec2 {
  const preset = STARTING_BALL_PRESETS.find((item) => item.id === presetId) ?? STARTING_BALL_PRESETS[0]
  return side === 'home' ? { ...preset.homePoint } : { x: 105 - preset.homePoint.x, y: 68 - preset.homePoint.y }
}

function bucketForPlayer(player: PlayerTacticalProfile): LineBucket {
  const group = getTacticalPositionGroup(player)
  if (group === 'goalkeeper') return 'gk'
  if (group === 'centralDefender' || group === 'fullBack') return 'def'
  if (group === 'defensiveMidfield' || group === 'centralMidfield' || group === 'attackingMidfield') return 'mid'
  if (group === 'winger' || group === 'striker') return 'fwd'
  return player.anchor.x < 32 ? 'def' : player.anchor.x < 60 ? 'mid' : 'fwd'
}

export function applyFormationToSide(
  players: PlayerTacticalProfile[],
  side: TeamSide,
  formation: FormationId,
): PlayerTacticalProfile[] {
  const slots = FORMATION_PRESETS[formation].slots
  const pool = players.map((player) => ({ player, bucket: bucketForPlayer(player) }))
  const updatedById = new Map<string, Vec2>()

  for (const slot of slots) {
    if (!pool.length) break
    let idx = pool.findIndex((item) => item.bucket === slot.bucket)
    if (idx < 0 && slot.bucket !== 'gk') {
      idx = pool.findIndex((item) => item.bucket !== 'gk')
    }
    if (idx < 0) idx = 0
    const chosen = pool.splice(idx, 1)[0]
    const anchor = side === 'home' ? { ...slot.anchor } : { x: 105 - slot.anchor.x, y: 68 - slot.anchor.y }
    updatedById.set(chosen.player.playerId, anchor)
  }

  return players.map((player) => {
    const anchor = updatedById.get(player.playerId)
    return anchor ? { ...player, anchor } : player
  })
}
