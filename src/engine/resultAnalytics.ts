import type { PlayerTacticalProfile, SimulationComparison, TacticalScenario, Vec2 } from '../types'

export interface PassLinkComparison {
  fromId: string
  toId: string
  fromName: string
  toName: string
  fromPoint: Vec2
  toPoint: Vec2
  modifiedCount: number
  baselineCount: number
  countDelta: number
  modifiedSuccessRate: number
  baselineSuccessRate: number
  successRateDelta: number
}

export interface ComparisonAnalytics {
  xgPerShot: {
    baseline: number
    modified: number
    delta: number
    summary: string
  }
  diffConfidence: {
    shotRateDiffCi: [number, number]
    shotRateStable: boolean
    retentionDiffCi: [number, number]
    retentionStable: boolean
    label: string
  }
  laneComparison: Array<{
    key: 'left' | 'centre' | 'right'
    label: string
    baseline: number
    modified: number
    delta: number
  }>
  passNetworkDiff: PassLinkComparison[]
  recommendations: string[]
}

export interface HeatmapGrid {
  cols: number
  rows: number
  maxCount: number
  cells: Array<{ col: number; row: number; count: number; intensity: number }>
}

function twoProportionDiffCi(p1: number, n1: number, p2: number, n2: number): [number, number] {
  if (!n1 || !n2) return [0, 0]
  const diff = p2 - p1
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2)
  const margin = 1.96 * se
  return [diff - margin, diff + margin]
}

export function buildHeatmapGrid(
  heatmaps: Record<string, Vec2[]>,
  playerIds: string[],
  cols = 12,
  rows = 8,
): HeatmapGrid {
  const counts = Array<number>(cols * rows).fill(0)
  for (const id of playerIds) {
    const points = heatmaps[id] ?? []
    for (const point of points) {
      const col = Math.min(cols - 1, Math.max(0, Math.floor((point.x / 105) * cols)))
      const row = Math.min(rows - 1, Math.max(0, Math.floor((point.y / 68) * rows)))
      counts[row * cols + col] += 1
    }
  }
  const maxCount = Math.max(1, ...counts)
  const cells = counts.map((count, index) => ({
    col: index % cols,
    row: Math.floor(index / cols),
    count,
    intensity: count / maxCount,
  }))
  return { cols, rows, maxCount, cells }
}

export function analyzeComparison(comparison: SimulationComparison, scenario: TacticalScenario): ComparisonAnalytics {
  const { baseline, modified, deltas } = comparison
  const baseXgPerShot = baseline.metrics.shotRate > 0 ? baseline.metrics.averageXg / baseline.metrics.shotRate : 0
  const modXgPerShot = modified.metrics.shotRate > 0 ? modified.metrics.averageXg / modified.metrics.shotRate : 0
  const xgShotDelta = modXgPerShot - baseXgPerShot
  const xgPerShotSummary = modified.metrics.shotRate <= 0
    ? '修改方案暂无射门样本'
    : Math.abs(xgShotDelta) < 0.004
      ? '单次射门质量与基准接近'
      : xgShotDelta > 0
        ? `每次起脚平均提升 ${(xgShotDelta * 100).toFixed(1)} xG%`
        : `每次起脚平均下降 ${(Math.abs(xgShotDelta) * 100).toFixed(1)} xG%`

  const n1 = baseline.metrics.possessions
  const n2 = modified.metrics.possessions
  const shotRateDiffCi = twoProportionDiffCi(baseline.metrics.shotRate, n1, modified.metrics.shotRate, n2)
  const retentionDiffCi = twoProportionDiffCi(baseline.metrics.retentionRate, n1, modified.metrics.retentionRate, n2)
  const shotRateStable = shotRateDiffCi[0] > 0 || shotRateDiffCi[1] < 0
  const retentionStable = retentionDiffCi[0] > 0 || retentionDiffCi[1] < 0
  const stabilityLabel = shotRateStable && retentionStable
    ? '射门率与控球延续率差值 95% 区间均不跨零'
    : shotRateStable || retentionStable
      ? '至少一项核心比率差值在当前样本量下未跨零'
      : '核心比率差值 95% 区间仍跨零，建议增加至 5,000+ 回合复核'

  const laneComparison: ComparisonAnalytics['laneComparison'] = [
    { key: 'left', label: '左路', baseline: baseline.metrics.leftShare, modified: modified.metrics.leftShare, delta: modified.metrics.leftShare - baseline.metrics.leftShare },
    { key: 'centre', label: '中路', baseline: baseline.metrics.centreShare, modified: modified.metrics.centreShare, delta: modified.metrics.centreShare - baseline.metrics.centreShare },
    { key: 'right', label: '右路', baseline: baseline.metrics.rightShare, modified: modified.metrics.rightShare, delta: modified.metrics.rightShare - baseline.metrics.rightShare },
  ]

  const playersById = new Map<string, PlayerTacticalProfile>([...scenario.home, ...scenario.away].map((p) => [p.playerId, p]))
  const baselineEdges = new Map(baseline.passNetwork.map((e) => [`${e.from}>${e.to}`, e]))
  const passNetworkDiff: PassLinkComparison[] = modified.passNetwork.slice(0, 10).map((edge) => {
    const base = baselineEdges.get(`${edge.from}>${edge.to}`)
    const fromPlayer = playersById.get(edge.from)
    const toPlayer = playersById.get(edge.to)
    return {
      fromId: edge.from,
      toId: edge.to,
      fromName: fromPlayer ? `${fromPlayer.shirtNumber} ${fromPlayer.name}` : edge.from,
      toName: toPlayer ? `${toPlayer.shirtNumber} ${toPlayer.name}` : edge.to,
      fromPoint: fromPlayer?.anchor ?? { x: 52.5, y: 34 },
      toPoint: toPlayer?.anchor ?? { x: 52.5, y: 34 },
      modifiedCount: edge.count,
      baselineCount: base?.count ?? 0,
      countDelta: edge.count - (base?.count ?? 0),
      modifiedSuccessRate: edge.successRate,
      baselineSuccessRate: base?.successRate ?? edge.successRate,
      successRateDelta: base ? edge.successRate - base.successRate : 0,
    }
  })

  const recommendations: string[] = []
  if (deltas.shotRate > 0.005 && deltas.retentionRate < -0.005) {
    recommendations.push('射门频率上升但控球延续率回落，说明向前冒险传递或提前起脚增多，注意中后场丢球后的反击保护。')
  } else if (deltas.shotRate > 0.005 && deltas.retentionRate >= -0.005) {
    recommendations.push('在不牺牲控球延续率的前提下提高了射门产出，当前接应站位与传跑分工较均衡。')
  } else if (deltas.shotRate < -0.005 && deltas.retentionRate > 0.005) {
    recommendations.push('控球更稳健但终结次数减少，可适度提高前腰或边锋的“前插”与“射门倾向”。')
  }

  if (xgShotDelta < -0.01 && deltas.shotRate > 0) {
    recommendations.push('单次射门平均 xG 下降，多出不少外围低质量远射；建议增加“禁区前沿接应”或“内切”跑位。')
  } else if (xgShotDelta > 0.01) {
    recommendations.push('单次射门平均 xG 改善，进攻终结位置更靠近球门或更从容。')
  }

  const shiftedLane = [...laneComparison].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0]
  if (shiftedLane && Math.abs(shiftedLane.delta) >= 0.04) {
    recommendations.push(`进攻通道向${shiftedLane.label}倾斜 ${shiftedLane.delta > 0 ? '+' : ''}${(shiftedLane.delta * 100).toFixed(1)} 个百分点，可检查弱侧是否有拉边接应点。`)
  }
  if (!shotRateStable && !retentionStable && n2 < 5000) {
    recommendations.push(`当前样本量（${n2.toLocaleString()} 回合）下比率差值置信区间仍跨越零点，定稿前建议切到 5,000 回合复核。`)
  }
  if (!recommendations.length) {
    recommendations.push('当前参数差异温和，建议在“回合回放”和“热区与传球网络”中核对关键球员的接应通道变化。')
  }

  return {
    xgPerShot: { baseline: baseXgPerShot, modified: modXgPerShot, delta: xgShotDelta, summary: xgPerShotSummary },
    diffConfidence: { shotRateDiffCi, shotRateStable, retentionDiffCi, retentionStable, label: stabilityLabel },
    laneComparison,
    passNetworkDiff,
    recommendations: recommendations.slice(0, 4),
  }
}
