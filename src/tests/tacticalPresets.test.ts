import { describe, expect, it } from 'vitest'
import { createDemoScenario } from '../engine/demo'
import { applyFormationToSide, FORMATION_PRESETS, type FormationId } from '../engine/formations'
import { summarizeScenarioChanges } from '../engine/scenarioDiff'
import { validateScenario } from '../engine/simulation'
import {
  computeRunVector,
  computeTeamGeometry,
  TACTICAL_PLAYBOOKS,
  TEAM_STYLE_PRESETS,
} from '../engine/tacticalPresets'

describe('阵型扩展、风格预设与球场几何计算', () => {
  it('7 种阵型预设均能完整分配 11 名球员且保持坐标在 105×68 球场内', () => {
    const scenario = createDemoScenario()
    const ids = Object.keys(FORMATION_PRESETS) as FormationId[]
    expect(ids).toEqual(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '3-4-2-1', '4-1-4-1', '5-3-2'])

    for (const id of ids) {
      const home = applyFormationToSide(scenario.home, 'home', id)
      const away = applyFormationToSide(scenario.away, 'away', id)
      expect(home).toHaveLength(11)
      expect(away).toHaveLength(11)
      for (const p of [...home, ...away]) {
        expect(p.anchor.x).toBeGreaterThanOrEqual(0)
        expect(p.anchor.x).toBeLessThanOrEqual(105)
        expect(p.anchor.y).toBeGreaterThanOrEqual(0)
        expect(p.anchor.y).toBeLessThanOrEqual(68)
      }
    }
  })

  it('4 套一键对照实验均通过引擎校验且包含可比较差异', () => {
    expect(TACTICAL_PLAYBOOKS).toHaveLength(4)
    for (const playbook of TACTICAL_PLAYBOOKS) {
      expect(() => validateScenario(playbook.baseline)).not.toThrow()
      expect(() => validateScenario(playbook.modified)).not.toThrow()
      const diff = summarizeScenarioChanges(playbook.baseline, playbook.modified)
      expect(diff.total).toBeGreaterThan(0)
      const allIds = new Set([...playbook.modified.home, ...playbook.modified.away].map(p => p.playerId))
      expect(allIds.has(playbook.focusPlayerId)).toBe(true)
    }
  })

  it('5 种球队战术风格预设均可合法应用到方案', () => {
    expect(TEAM_STYLE_PRESETS).toHaveLength(5)
    for (const preset of TEAM_STYLE_PRESETS) {
      const scenario = createDemoScenario()
      scenario.homeTactics = { ...preset.tactics }
      expect(() => validateScenario(scenario)).not.toThrow()
    }
  })

  it('球队几何指标随防线高度与阵型宽度同向变化', () => {
    const scenario = createDemoScenario()
    const low = computeTeamGeometry(scenario.home, { ...scenario.homeTactics, defensiveLine: 20, width: 25 }, 'home')
    const high = computeTeamGeometry(scenario.home, { ...scenario.homeTactics, defensiveLine: 85, width: 90 }, 'home')
    expect(high.defensiveLineDepth).toBeGreaterThan(low.defensiveLineDepth)
    expect(high.compactnessWidth).toBeGreaterThan(low.compactnessWidth)
  })

  it('跑位意图向量能正确区分主客队进攻方向与内切跑位', () => {
    const scenario = createDemoScenario()
    const homeWinger = { ...scenario.home.find(p => p.playerId === 'home-7')!, runPattern: '内切' as const }
    const awayStriker = { ...scenario.away.find(p => p.playerId === 'away-9')!, runPattern: '前插' as const }

    const homeVec = computeRunVector(homeWinger, scenario.homeTactics, scenario.startingBall)
    const awayVec = computeRunVector(awayStriker, scenario.awayTactics, scenario.startingBall)

    expect(homeVec.to.x).toBeGreaterThan(homeVec.from.x)
    expect(Math.abs(homeVec.to.y - 34)).toBeLessThan(Math.abs(homeWinger.anchor.y - 34))
    expect(awayVec.to.x).toBeLessThan(awayVec.from.x)
  })

  it('applyFormationToSide 保持中轴与左右边路对应而不互换边路', () => {
    const scenario = createDemoScenario()
    for (const formation of ['4-4-2', '3-5-2'] as const) {
      const arranged = applyFormationToSide(scenario.home, 'home', formation)
      const lb = arranged.find(p => p.playerId === 'home-3')!
      const rb = arranged.find(p => p.playerId === 'home-2')!
      const dm = arranged.find(p => p.playerId === 'home-6')!
      const st = arranged.find(p => p.playerId === 'home-9')!
      expect(lb.anchor.y).toBeLessThan(34)
      expect(rb.anchor.y).toBeGreaterThan(34)
      expect(dm.anchor.x).toBeLessThan(st.anchor.x)
      expect(st.anchor.x).toBeGreaterThanOrEqual(70)
    }
  })
})
