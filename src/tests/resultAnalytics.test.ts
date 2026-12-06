import { describe, expect, it } from 'vitest'
import { createDemoScenario } from '../engine/demo'
import { applyFormationToSide, startingBallForPreset } from '../engine/formations'
import { analyzeComparison, buildHeatmapGrid } from '../engine/resultAnalytics'
import { compareScenarios, validateScenario } from '../engine/simulation'

describe('阵型预设与结果深度分析', () => {
  it('应用四种阵型预设后双方仍保持 11 人合法站位与有效指令', () => {
    for (const formation of ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'] as const) {
      const scenario = createDemoScenario()
      scenario.home = applyFormationToSide(scenario.home, 'home', formation)
      scenario.away = applyFormationToSide(scenario.away, 'away', formation)
      scenario.startingBall = startingBallForPreset('midfield', 'home')
      expect(scenario.home).toHaveLength(11)
      expect(scenario.away).toHaveLength(11)
      expect(() => validateScenario(scenario)).not.toThrow()
    }
  })

  it('客队持球开球预设按客队进攻方向镜像映射', () => {
    const homeBuildUp = startingBallForPreset('build-up', 'home')
    const awayBuildUp = startingBallForPreset('build-up', 'away')
    expect(homeBuildUp.x).toBeLessThan(30)
    expect(awayBuildUp.x).toBeGreaterThan(75)
  })

  it('analyzeComparison 输出 xG/射门、双样本差值 CI、通道对比与传球网络差异', () => {
    const baseline = createDemoScenario()
    baseline.iterations = 300
    const modified = structuredClone(baseline)
    modified.home[7].duty = '进攻'
    modified.home[7].runPattern = '前插'
    modified.home[7].shootTendency = 92
    modified.homeTactics.focus = '左路'

    const comparison = compareScenarios(baseline, modified)
    const analytics = analyzeComparison(comparison, modified)

    expect(analytics.xgPerShot.modified).toBeGreaterThanOrEqual(0)
    expect(analytics.diffConfidence.shotRateDiffCi[0]).toBeLessThanOrEqual(analytics.diffConfidence.shotRateDiffCi[1])
    expect(analytics.laneComparison).toHaveLength(3)
    expect(analytics.passNetworkDiff.length).toBeGreaterThan(0)
    expect(analytics.recommendations.length).toBeGreaterThan(0)

    const grid = buildHeatmapGrid(comparison.modified.playerHeatmaps, modified.home.map(p => p.playerId))
    expect(grid.cells).toHaveLength(12 * 8)
    expect(grid.maxCount).toBeGreaterThan(0)
  })
})
