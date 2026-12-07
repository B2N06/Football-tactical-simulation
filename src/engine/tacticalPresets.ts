import type { PlayerTacticalProfile, TacticalScenario, TeamSide, TeamTactics, Vec2 } from '../types'
import { clamp, distance } from './coordinates'
import { createDemoScenario } from './demo'
import { applyFormationToSide } from './formations'
import { getTacticalPositionGroup } from './playerInstructions'
import { computeBaseAttackRunPoint, computeDefensiveBasePoint } from './simulation'

export interface TeamStylePreset {
  id: 'tiki-taka' | 'gegenpress' | 'low-block' | 'wing-play' | 'direct-counter'
  label: string
  summary: string
  tactics: TeamTactics
}

export const TEAM_STYLE_PRESETS: TeamStylePreset[] = [
  {
    id: 'tiki-taka',
    label: '控球传控',
    summary: '短传短距渗透，高位防线压缩中路空当。',
    tactics: { width: 68, depth: 62, defensiveLine: 66, pressing: 72, transitionSpeed: 52, buildUp: '短传组织', focus: '中路' },
  },
  {
    id: 'gegenpress',
    label: '高位逼抢',
    summary: '防线大幅前提，强压迫夺回球权后就地提速。',
    tactics: { width: 60, depth: 70, defensiveLine: 78, pressing: 88, transitionSpeed: 78, buildUp: '混合推进', focus: '均衡' },
  },
  {
    id: 'low-block',
    label: '低位防反',
    summary: '回收阵型保护禁区弧顶，得球后快速直传打身后。',
    tactics: { width: 44, depth: 36, defensiveLine: 30, pressing: 38, transitionSpeed: 86, buildUp: '快速直接', focus: '均衡' },
  },
  {
    id: 'wing-play',
    label: '两翼叠瓦',
    summary: '拉开场地宽度制造边路 2v1，强化边肋部联动。',
    tactics: { width: 86, depth: 64, defensiveLine: 56, pressing: 60, transitionSpeed: 72, buildUp: '混合推进', focus: '右路' },
  },
  {
    id: 'direct-counter',
    label: '快速直传',
    summary: '拉大纵深直接联系前场支点与冲刺前锋。',
    tactics: { width: 62, depth: 76, defensiveLine: 44, pressing: 54, transitionSpeed: 90, buildUp: '快速直接', focus: '均衡' },
  },
]

export interface TacticalPlaybook {
  id: string
  title: string
  tag: string
  hypothesis: string
  whatChanged: string
  focusPlayerId: string
  baseline: TacticalScenario
  modified: TacticalScenario
}

function withPlayerUpdate(
  players: PlayerTacticalProfile[],
  playerId: string,
  updater: (player: PlayerTacticalProfile) => PlayerTacticalProfile,
): PlayerTacticalProfile[] {
  return players.map((player) => (player.playerId === playerId ? updater(player) : player))
}

function buildPlaybooks(): TacticalPlaybook[] {
  const base1 = createDemoScenario()
  const mod1 = structuredClone(base1)
  mod1.id = 'playbook-inverted-fullback'
  mod1.name = '实验 · 边后卫内收破密集'
  mod1.home = withPlayerUpdate(mod1.home, 'home-2', (p) => ({
    ...p,
    role: '内收边后卫',
    duty: '支援',
    runPattern: '内切',
    anchor: { x: 35, y: 45 },
    passForward: 72,
    passRisk: 58,
  }))
  mod1.home = withPlayerUpdate(mod1.home, 'home-7', (p) => ({
    ...p,
    role: '内锋',
    duty: '进攻',
    runPattern: '内切',
    shootTendency: 78,
  }))
  mod1.home = withPlayerUpdate(mod1.home, 'home-10', (p) => ({
    ...p,
    runPattern: '前插',
    passRisk: 64,
  }))
  mod1.homeTactics = { ...mod1.homeTactics, width: 58, buildUp: '短传组织', focus: '中路' }

  const base2 = createDemoScenario()
  const mod2 = structuredClone(base2)
  mod2.id = 'playbook-high-press-trap'
  mod2.name = '实验 · 高位逼抢抗压测试'
  mod2.awayTactics = { ...mod2.awayTactics, defensiveLine: 78, pressing: 88, transitionSpeed: 76 }
  for (const id of ['away-9', 'away-11', 'away-7']) {
    mod2.away = withPlayerUpdate(mod2.away, id, (p) => ({
      ...p,
      pressIntensity: 88,
      marking: 78,
    }))
  }

  const base3 = createDemoScenario()
  const mod3 = structuredClone(base3)
  mod3.id = 'playbook-double-pivot-4231'
  mod3.name = '实验 · 4-2-3-1 双后腰稳控'
  mod3.home = applyFormationToSide(mod3.home, 'home', '4-2-3-1')
  mod3.home = withPlayerUpdate(mod3.home, 'home-8', (p) => ({
    ...p,
    duty: '支援',
    runPattern: '回撤接应',
    passRisk: 42,
  }))
  mod3.home = withPlayerUpdate(mod3.home, 'home-10', (p) => ({
    ...p,
    role: '高级组织核心',
    runPattern: '自由跑位',
    passForward: 76,
  }))
  mod3.homeTactics = { ...mod3.homeTactics, width: 72, depth: 54, buildUp: '短传组织' }

  const base4 = createDemoScenario()
  const mod4 = structuredClone(base4)
  mod4.id = 'playbook-direct-wing-442'
  mod4.name = '实验 · 4-4-2 两翼直塞快攻'
  mod4.home = applyFormationToSide(mod4.home, 'home', '4-4-2')
  mod4.home = withPlayerUpdate(mod4.home, 'home-7', (p) => ({
    ...p,
    runPattern: '套边',
    passForward: 78,
    carryTendency: 80,
  }))
  mod4.home = withPlayerUpdate(mod4.home, 'home-11', (p) => ({
    ...p,
    runPattern: '套边',
    passForward: 76,
    carryTendency: 78,
  }))
  mod4.homeTactics = { ...mod4.homeTactics, width: 82, depth: 74, transitionSpeed: 86, buildUp: '快速直接' }

  return [
    {
      id: 'inverted-fullback',
      title: '边后卫内收破密集',
      tag: '阵地渗透',
      hypothesis: '2 号右后卫内收至肋部出球、7 号内锋攻击半空间，检验中路渗透与控球延续率取舍。',
      whatChanged: '2 号右后卫内切支援 · 7 号右边锋内锋 · 主队短传偏中路',
      focusPlayerId: 'home-2',
      baseline: base1,
      modified: mod1,
    },
    {
      id: 'high-press-trap',
      title: '高位逼抢抗压测试',
      tag: '压迫反制',
      hypothesis: '客队前提防线（78/100）并强化前场三人压迫（88/100），检验主队后场短传组织的失误风险。',
      whatChanged: '客队防线 78/100 · 压迫 88/100 · 客队锋线强逼抢',
      focusPlayerId: 'away-9',
      baseline: base2,
      modified: mod2,
    },
    {
      id: 'double-pivot-4231',
      title: '4-2-3-1 双后腰稳控',
      tag: '阵型重构',
      hypothesis: '主队切为 4-2-3-1 并让 8 号回撤接应双后腰，观察控球延续率与 10 号前场调度。',
      whatChanged: '4-2-3-1 站位 · 8 号回撤接应 · 10 号高级组织',
      focusPlayerId: 'home-10',
      baseline: base3,
      modified: mod3,
    },
    {
      id: 'direct-wing-442',
      title: '4-4-2 两翼直塞快攻',
      tag: '转换提速',
      hypothesis: '拉开宽度 82 + 快速直接打法，检验边锋套边推进与单回合平均推进距离增益。',
      whatChanged: '4-4-2 站位 · 宽度 82 / 转换 86 · 双边锋套边',
      focusPlayerId: 'home-9',
      baseline: base4,
      modified: mod4,
    },
  ]
}

export const TACTICAL_PLAYBOOKS: TacticalPlaybook[] = buildPlaybooks()

export interface TeamGeometryMetrics {
  defensiveLineX: number
  attackingLineX: number
  defensiveLineDepth: number
  compactnessDepth: number
  compactnessWidth: number
}

export function computeTeamGeometry(
  players: PlayerTacticalProfile[],
  tactics: TeamTactics,
  side: TeamSide,
): TeamGeometryMetrics {
  const outfield = players.filter((player) => getTacticalPositionGroup(player) !== 'goalkeeper')
  const sample = outfield.length ? outfield : players
  if (!sample.length) {
    return {
      defensiveLineX: side === 'home' ? 20 : 85,
      attackingLineX: side === 'home' ? 75 : 30,
      defensiveLineDepth: 20,
      compactnessDepth: 55,
      compactnessWidth: 40,
    }
  }
  // When defending against an opponent, defensiveTarget pushes the line by (defensiveLine - 50) * 0.18 toward the opponent.
  const defendingAgainstDirection: 1 | -1 = side === 'home' ? -1 : 1
  const adjustedPoints = sample.map((player) => {
    const base = computeDefensiveBasePoint(player, tactics, defendingAgainstDirection)
    return {
      x: clamp(base.x, 1, 104),
      y: clamp(base.y, 2, 66),
    }
  })

  const xs = adjustedPoints.map((point) => point.x)
  const ys = adjustedPoints.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)

  const defensiveLineX = side === 'home' ? minX : maxX
  const attackingLineX = side === 'home' ? maxX : minX
  const defensiveLineDepth = side === 'home' ? defensiveLineX : 105 - defensiveLineX

  return {
    defensiveLineX,
    attackingLineX,
    defensiveLineDepth,
    compactnessDepth: Math.max(0, maxX - minX),
    compactnessWidth: Math.max(0, maxY - minY),
  }
}

export function computeRunVector(
  player: PlayerTacticalProfile,
  tactics: TeamTactics,
  ball: Vec2,
): { from: Vec2; to: Vec2; length: number } {
  const attackDirection: 1 | -1 = player.side === 'home' ? 1 : -1
  const base = computeBaseAttackRunPoint(player, ball, tactics, attackDirection, 0)
  const to = {
    x: clamp(base.x, 0, 104),
    y: clamp(base.y, 2, 66),
  }
  return {
    from: player.anchor,
    to,
    length: distance(player.anchor, to),
  }
}

export const GLOSSARY_TERMS: Record<'xG' | 'CI95' | 'fieldTilt' | 'shotRate' | 'retentionRate' | 'halfSpace', { label: string; summary: string }> = {
  xG: {
    label: 'xG（预期进球）',
    summary: '衡量单次射门位置、角度与防守压迫下的得分概率（0–1）；可按“每回合平均 xG”或“每次射门 xG”评估创造机会的质量。',
  },
  CI95: {
    label: '95% 置信区间',
    summary: '反映随机采样波动的稳定范围；两组方案差值区间若“不跨零”，说明该变化在当前样本量下方向较稳健。',
  },
  fieldTilt: {
    label: '场地倾斜（Field Tilt）',
    summary: '双方在进攻三区触球/动作事件中本队所占比例，用来衡量前场压制力而非纯后场倒脚控球。',
  },
  shotRate: {
    label: '射门回合率',
    summary: '在推演样本中，以起脚射门结束的进攻回合占比；“百分点”为两次比率的直接差值（非相对比例）。',
  },
  retentionRate: {
    label: '控球延续率',
    summary: '回合结束时仍保持球权或以射门收尾的比例；与射门率一起反映攻守风险取舍。',
  },
  halfSpace: {
    label: '五通道与肋部（半空间 / Half-Space）',
    summary: '将球场纵向划分为左/右两条边路、左/右两条肋部（半空间）与中路；肋部兼具纵深视野与破防角度，是现代阵地渗透关键区域。',
  },
}
