import type { SimulationComparison } from '../types'
import { buildComparisonVerdict, presentComparisonMetrics } from '../engine/resultPresentation'

export function escapeReportHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

export function comparisonCsv(comparison: SimulationComparison): string {
  const keys = Object.keys(comparison.deltas) as Array<keyof SimulationComparison['deltas']>
  return '\uFEFF' + ['metric,baseline,modified,delta', ...keys.map(key => `${key},${comparison.baseline.metrics[key]},${comparison.modified.metrics[key]},${comparison.deltas[key]}`)].join('\r\n')
}

export function comparisonReportHtml(comparison: SimulationComparison): string {
  const metrics = presentComparisonMetrics(comparison)
  const verdict = buildComparisonVerdict(comparison, metrics.some(item => item.tone !== 'neutral'))
  const rows = metrics.map(metric => `<tr><th scope="row">${escapeReportHtml(metric.label)}</th><td>${escapeReportHtml(metric.baseline)}</td><td>${escapeReportHtml(metric.modified)}</td><td>${escapeReportHtml(metric.deltaText)}</td></tr>`).join('')
  const baseXgShot = comparison.baseline.metrics.shotRate > 0 ? comparison.baseline.metrics.averageXg / comparison.baseline.metrics.shotRate : 0
  const modXgShot = comparison.modified.metrics.shotRate > 0 ? comparison.modified.metrics.averageXg / comparison.modified.metrics.shotRate : 0
  const laneRows = [
    ['左路通道', comparison.baseline.metrics.leftShare, comparison.modified.metrics.leftShare],
    ['中路通道', comparison.baseline.metrics.centreShare, comparison.modified.metrics.centreShare],
    ['右路通道', comparison.baseline.metrics.rightShare, comparison.modified.metrics.rightShare],
  ].map(([label, baseVal, modVal]) => {
    const b = Number(baseVal) * 100
    const m = Number(modVal) * 100
    const d = m - b
    return `<tr><th scope="row">${label}</th><td>${b.toFixed(1)}%</td><td>${m.toFixed(1)}%</td><td>${d >= 0 ? '+' : ''}${d.toFixed(1)} 个百分点</td></tr>`
  }).join('')
  const topLinks = comparison.modified.passNetwork.slice(0, 6).map(edge =>
    `<tr><td>${escapeReportHtml(edge.from)} → ${escapeReportHtml(edge.to)}</td><td>${edge.count} 次</td><td>${(edge.successRate * 100).toFixed(1)}%</td></tr>`
  ).join('')
  const notes = [...new Set([...comparison.baseline.qualityNotes, ...comparison.modified.qualityNotes])].map(note => `<li>${escapeReportHtml(note)}</li>`).join('')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>足球战术推演对比报告</title><style>
  body{font:15px/1.68 "PingFang SC","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif;color:#1F1A1C;background:#F4F0E8;max-width:920px;margin:32px auto;padding:28px}
  .sheet{background:#FAF7F1;border:1px solid rgba(31,26,28,.16);padding:32px 36px}
  small.kicker{display:block;font:11px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.12em;color:#7D572B}
  h1{font:500 28px/1.3 "Songti SC","Noto Serif SC",Georgia,serif;color:#5A1822;margin:6px 0 12px}
  h2{font:500 18px/1.4 "Songti SC","Noto Serif SC",Georgia,serif;color:#1F1A1C;margin:28px 0 10px;border-left:3px solid #5A1822;padding-left:10px}
  .verdict{border:1px solid #C69C6D;background:#ECE5D8;padding:14px 18px;margin:18px 0}
  .verdict b{display:block;color:#5A1822;font-size:16px;margin-bottom:4px}
  table{border-collapse:collapse;width:100%;margin-top:8px;background:#fff}
  th,td{border:1px solid rgba(31,26,28,.18);padding:10px 12px;text-align:left;font-size:13px}
  thead th{background:#ECE5D8;color:#1F1A1C}
  p.note,ul{color:#594E51;font-size:13px}
  @media print{body{background:#fff;padding:0;margin:0;max-width:none}.sheet{border:0;background:#fff;padding:0}h2,table,.verdict{break-inside:avoid}}
  @page{size:A4;margin:18mm}
  </style></head><body><div class="sheet"><small class="kicker">MOSSNYX / FOOTBALL TACTICAL SIMULATION</small><h1>战术推演对比报告</h1><p>生成时间：${escapeReportHtml(new Date(comparison.modified.createdAt).toLocaleString('zh-CN'))}<br>基准回合数：${comparison.baseline.metrics.possessions.toLocaleString()} · 修改回合数：${comparison.modified.metrics.possessions.toLocaleString()} · 随机种子：${comparison.modified.seed}</p><div class="verdict"><b>${escapeReportHtml(verdict.title)}</b><span>${escapeReportHtml(verdict.summary)}</span></div><h2>核心指标对比</h2><table><thead><tr><th>指标</th><th>基准方案</th><th>修改方案</th><th>变化</th></tr></thead><tbody>${rows}<tr><th scope="row">每次射门平均 xG</th><td>${baseXgShot.toFixed(3)}</td><td>${modXgShot.toFixed(3)}</td><td>${modXgShot - baseXgShot >= 0 ? '+' : ''}${(modXgShot - baseXgShot).toFixed(3)}</td></tr></tbody></table><h2>进攻通道分布对比</h2><table><thead><tr><th>通道</th><th>基准占比</th><th>修改占比</th><th>变化</th></tr></thead><tbody>${laneRows}</tbody></table>${topLinks ? `<h2>高频传球连接（修改方案）</h2><table><thead><tr><th>连接</th><th>频次</th><th>成功率</th></tr></thead><tbody>${topLinks}</tbody></table>` : ''}<h2>95% 蒙特卡洛置信区间</h2><p>基准射门回合率：${comparison.baseline.confidenceInterval.shotRate.map(value => `${(value * 100).toFixed(1)}%`).join(' – ')}<br>修改射门回合率：${comparison.modified.confidenceInterval.shotRate.map(value => `${(value * 100).toFixed(1)}%`).join(' – ')}<br>基准控球延续率：${comparison.baseline.confidenceInterval.retentionRate.map(value => `${(value * 100).toFixed(1)}%`).join(' – ')}<br>修改控球延续率：${comparison.modified.confidenceInterval.retentionRate.map(value => `${(value * 100).toFixed(1)}%`).join(' – ')}</p><h2>数据质量与模型说明</h2><ul>${notes}</ul><p class="note">本报告为概率分析；显示阈值不等同于统计显著性。模型不构成真实比赛预测，核心计算未使用 AI。浏览器可在打印选项中选择“另存为 PDF”。</p></div></body></html>`
}

export function downloadBrowserFile(name: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url; link.download = name; link.hidden = true
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function openPrintableReport(html: string): void {
  const report = window.open('', '_blank')
  if (!report) throw new Error('浏览器拦截了报告窗口；请允许此网站弹出窗口后重试。')
  report.opener = null
  report.document.open(); report.document.write(html); report.document.close()
  report.focus()
  setTimeout(() => { if (!report.closed) report.print() }, 250)
}
