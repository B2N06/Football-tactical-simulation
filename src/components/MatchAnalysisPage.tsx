import { useEffect, useMemo, useState } from 'react'
import { Pitch, type PitchHighlightedEvent, type PitchPassLink, type PitchShotMarker } from './Pitch'
import { TermTip } from './TermTip'
import { flipPoint } from '../engine/coordinates'
import { createScenarioFromBundles } from '../engine/history'
import type { CanonicalMatchBundle, MatchEvent, StoredMatchSummary } from '../types'

const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const labels: Record<MatchEvent['kind'], string> = {
  pass: '传球',
  carry: '持球推进',
  shot: '射门',
  duel: '对抗',
  pressure: '压迫',
  turnover: '丢失球权',
  recovery: '夺回球权',
}

export function MatchAnalysisPage({ matches }: { matches: StoredMatchSummary[] }) {
  const [selectedId, setSelectedId] = useState(matches[0]?.id ?? '')
  const [bundle, setBundle] = useState<CanonicalMatchBundle | null>(null)
  const [frameIndex, setFrameIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showShotMap, setShowShotMap] = useState(false)
  const [showPassNetwork, setShowPassNetwork] = useState(false)
  const [showZones, setShowZones] = useState(false)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [kindFilter, setKindFilter] = useState<'all' | MatchEvent['kind']>('all')
  const [teamFilter, setTeamFilter] = useState<'all' | 'home' | 'away'>('all')

  useEffect(() => {
    if (!matches.some(match => match.id === selectedId)) setSelectedId(matches[0]?.id ?? '')
  }, [matches, selectedId])

  useEffect(() => {
    let active = true
    if (!selectedId) { setBundle(null); setLoading(false); setError(''); setSelectedEventId(null); return }
    setLoading(true); setError(''); setBundle(null); setSelectedEventId(null)
    void window.footballApi.getMatchBundle(selectedId).then(value => {
      if (active) { setBundle(value); setFrameIndex(0); setKindFilter('all'); setTeamFilter('all') }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : String(reason)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [selectedId])

  const baseScenario = useMemo(() => {
    if (!bundle || !bundle.players.length) return null
    try {
      return createScenarioFromBundles([bundle])
    } catch {
      return null
    }
  }, [bundle])

  const positions = useMemo(() => {
    if (!bundle || !baseScenario) return null
    const frame = bundle.frames[frameIndex]
    const rosterIds = new Set([...baseScenario.home, ...baseScenario.away].map(player => player.playerId))
    const observed = new Map(frame?.confidence === 'observed' ? frame.players.filter(player => player.playerId && rosterIds.has(player.playerId)).map(player => [player.playerId!, player.position]) : [])
    const apply = (players: typeof baseScenario.home) => players.map(player => ({ ...player, anchor: observed.get(player.playerId) ?? player.anchor }))
    return { home: apply(baseScenario.home), away: apply(baseScenario.away), observedCount: observed.size }
  }, [bundle, baseScenario, frameIndex])

  const names = useMemo(() => new Map(bundle?.players.map(player => [player.id, player.name])), [bundle])
  const shots = bundle?.events.filter(event => event.kind === 'shot') ?? []
  const passes = bundle?.events.filter(event => event.kind === 'pass') ?? []
  const attributed = bundle?.events.filter(event => event.playerId).length ?? 0
  const xgShots = shots.filter(event => event.xg !== undefined)
  const frame = bundle?.frames[frameIndex]

  const shotMarkers = useMemo<PitchShotMarker[]>(() => {
    if (!bundle || !showShotMap) return []
    return shots
      .filter(event => (
        teamFilter === 'all' ||
        (teamFilter === 'home' && event.teamId === bundle.match.homeTeamId) ||
        (teamFilter === 'away' && event.teamId === bundle.match.awayTeamId)
      ))
      .map(event => {
        const point = event.teamId === bundle.match.homeTeamId ? event.start : flipPoint(event.start)
        return {
          id: event.id,
          x: point.x,
          y: point.y,
          xg: event.xg,
          goal: event.outcome === 'success',
          side: event.teamId === bundle.match.homeTeamId ? 'home' : 'away',
        }
      })
  }, [bundle, shots, showShotMap, teamFilter])

  const passLinks = useMemo<PitchPassLink[]>(() => {
    if (!bundle || !positions) return []
    const posById = new Map<string, { x: number; y: number }>(
      [...positions.home, ...positions.away].map(player => [player.playerId, player.anchor]),
    )
    const edges = new Map<string, { fromId: string; toId: string; count: number; success: number }>()
    for (const event of bundle.events) {
      if (event.kind !== 'pass' || !event.playerId || !event.recipientId) continue
      if (teamFilter === 'home' && event.teamId !== bundle.match.homeTeamId) continue
      if (teamFilter === 'away' && event.teamId !== bundle.match.awayTeamId) continue
      if (!posById.has(event.playerId) || !posById.has(event.recipientId)) continue
      const key = `${event.playerId}>${event.recipientId}`
      const edge = edges.get(key) ?? { fromId: event.playerId, toId: event.recipientId, count: 0, success: 0 }
      edge.count += 1
      if (event.outcome === 'success') edge.success += 1
      edges.set(key, edge)
    }
    return [...edges.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 14)
      .map(edge => ({
        from: posById.get(edge.fromId)!,
        to: posById.get(edge.toId)!,
        count: edge.count,
        successRate: edge.success / edge.count,
      }))
  }, [bundle, positions, teamFilter])

  const teamComparison = useMemo(() => {
    if (!bundle) return null
    const statsFor = (tid: string) => {
      const teamEvents = bundle.events.filter(event => event.teamId === tid)
      const teamPasses = teamEvents.filter(event => event.kind === 'pass')
      const completedPasses = teamPasses.filter(event => event.outcome === 'success').length
      const knownPasses = teamPasses.filter(event => event.outcome !== undefined).length
      const teamShots = teamEvents.filter(event => event.kind === 'shot')
      const knownXg = teamShots.filter(event => event.xg !== undefined)
      return {
        name: bundle.teams.find(team => team.id === tid)?.name ?? tid,
        passes: teamPasses.length,
        passRate: knownPasses ? `${((completedPasses / knownPasses) * 100).toFixed(0)}%` : '未提供',
        shots: teamShots.length,
        xg: knownXg.length ? knownXg.reduce((sum, event) => sum + (event.xg ?? 0), 0).toFixed(2) : '未提供',
      }
    }
    return {
      home: statsFor(bundle.match.homeTeamId),
      away: statsFor(bundle.match.awayTeamId),
    }
  }, [bundle])

  const sortedEvents = useMemo(() => {
    if (!bundle) return []
    return bundle.events
      .filter(event => (kindFilter === 'all' || event.kind === kindFilter) && (
        teamFilter === 'all' ||
        (teamFilter === 'home' && event.teamId === bundle.match.homeTeamId) ||
        (teamFilter === 'away' && event.teamId === bundle.match.awayTeamId)
      ))
      .slice()
      .sort((a, b) => a.second - b.second)
  }, [bundle, kindFilter, teamFilter])

  const selectedEvent = useMemo(
    () => (selectedEventId ? bundle?.events.find(event => event.id === selectedEventId) ?? null : null),
    [bundle, selectedEventId],
  )

  const highlightedEvent = useMemo<PitchHighlightedEvent | null>(() => {
    if (!bundle || !selectedEvent) return null
    const isHome = selectedEvent.teamId === bundle.match.homeTeamId
    const norm = (point: { x: number; y: number }) => (isHome ? point : flipPoint(point))
    return {
      start: norm(selectedEvent.start),
      end: selectedEvent.end ? norm(selectedEvent.end) : undefined,
      kind: selectedEvent.kind,
      outcome: selectedEvent.outcome,
    }
  }, [bundle, selectedEvent])

  return (
    <div className="content-stack">
      <div className="section-intro">
        <div>
          <span className="eyebrow">MATCH / OBSERVED DATA</span>
          <h2>从真实事件，读懂比赛。</h2>
          <p>数据覆盖按文件实际内容展示。空间快照与推断站位分开说明。</p>
        </div>
        <label className="select-field">
          分析比赛
          <select aria-label="分析比赛" value={selectedId} onChange={event => setSelectedId(event.target.value)} disabled={!matches.length}>
            {matches.length ? matches.map(match => <option key={match.id} value={match.id}>{match.homeTeam} vs {match.awayTeam}</option>) : <option value="">先导入比赛数据</option>}
          </select>
        </label>
      </div>

      {!matches.length && <section className="panel empty-state"><b>还没有可分析的比赛</b><p>在数据中心载入示例或导入比赛，再回到这里查看事件与空间数据。</p></section>}
      {loading && <section className="page-loading" role="status"><span className="spinner" />正在读取所选比赛</section>}
      {error && <section className="notice-inline notice-inline--error" role="alert">{error}</section>}

      {bundle && !loading && (
        <>
          <div className="analysis-layout">
            <section className="panel pitch-panel">
              <div className="panel__head">
                <div>
                  <h3>{bundle.teams.find(team => team.id === bundle.match.homeTeamId)?.name} vs {bundle.teams.find(team => team.id === bundle.match.awayTeamId)?.name}</h3>
                  <span>{bundle.match.competition} · {bundle.match.date || '日期未知'}</span>
                </div>
                <div className="button-row">
                  <button type="button" className={`chip-btn ${showZones ? 'is-active' : ''}`} aria-pressed={showZones} onClick={() => setShowZones(value => !value)}>
                    五通道网格
                  </button>
                  {passLinks.length > 0 && (
                    <button type="button" className={`chip-btn ${showPassNetwork ? 'is-active' : ''}`} aria-pressed={showPassNetwork} onClick={() => setShowPassNetwork(value => !value)}>
                      {showPassNetwork ? '隐藏传球网络' : `叠加传球网络 (${passLinks.length})`}
                    </button>
                  )}
                  {shots.length > 0 && (
                    <button type="button" className={`chip-btn ${showShotMap ? 'is-active' : ''}`} aria-pressed={showShotMap} onClick={() => setShowShotMap(value => !value)}>
                      {showShotMap ? '隐藏射门图' : `叠加射门图 (${shots.length})`}
                    </button>
                  )}
                  <span className="status-tag">{positions?.observedCount ? `${positions.observedCount} 人有观测坐标` : '站位由模型推断'}</span>
                </div>
              </div>
              {positions ? (
                <>
                  <Pitch
                    home={positions.home}
                    away={positions.away}
                    passLinks={showPassNetwork ? passLinks : []}
                    shotMarkers={shotMarkers}
                    showTacticalZones={showZones}
                    activeSide={teamFilter === 'away' ? 'away' : 'home'}
                    highlightedEvent={highlightedEvent}
                  />
                  <div className="pitch-legend">
                    <span><i className="home-dot" />主队（左→右）</span>
                    <span><i className="away-dot" />客队（右→左）</span>
                    {showPassNetwork && <span>传球线：绿≥80% · 金≥60% · 红&lt;60%</span>}
                    {showShotMap && <span>射门点：实心=进球 · 大小=xG · 虚线=无xG</span>}
                  </div>
                </>
              ) : <div className="empty-state">文件未提供足够阵容，无法生成球员站位。</div>}
              {selectedEvent && (
                <div className="selected-event-banner">
                  <div>
                    <b>{formatClock(selectedEvent.second)} · {labels[selectedEvent.kind]}</b>
                    <span>
                      {names.get(selectedEvent.playerId ?? '') ?? '球员未标识'}
                      {selectedEvent.recipientId ? ` → ${names.get(selectedEvent.recipientId) ?? '队友'}` : ''}
                      {' · '}
                      ({selectedEvent.start.x.toFixed(1)}, {selectedEvent.start.y.toFixed(1)})
                      {selectedEvent.end ? ` → (${selectedEvent.end.x.toFixed(1)}, ${selectedEvent.end.y.toFixed(1)})` : ''}
                      {selectedEvent.xg !== undefined ? ` · xG ${selectedEvent.xg.toFixed(2)}` : ''}
                    </span>
                  </div>
                  <button type="button" className="chip-btn" onClick={() => setSelectedEventId(null)}>清除选中</button>
                </div>
              )}
              {bundle.frames.length > 0 && (
                <label className="slider-field" style={{ marginTop: 18 }}>
                  <span>空间帧 {frameIndex + 1} / {bundle.frames.length}<b>{frame?.second.toFixed(1)} 秒</b></span>
                  <input aria-label="空间帧" type="range" min="0" max={bundle.frames.length - 1} value={frameIndex} onChange={event => setFrameIndex(Number(event.target.value))} />
                </label>
              )}
              <p className="panel-footnote">{positions?.observedCount ? '有身份标识的球员采用所选帧坐标；其余球员以事件校准站位补齐。' : '无可绑定球员的观测坐标，展示基于阵容和历史事件生成的推断站位。'} 快照不等于完整逐帧追踪。</p>
            </section>

            <aside className="analysis-side">
              <section className="panel">
                <span className="eyebrow">COVERAGE / COUNTS</span>
                <h3>实际数据覆盖</h3>
                <dl className="settings-list">
                  <div><dt>比赛事件</dt><dd>{bundle.events.length.toLocaleString()}</dd></div>
                  <div><dt>空间帧</dt><dd>{bundle.frames.length.toLocaleString()}</dd></div>
                  <div><dt>球员档案</dt><dd>{bundle.players.length}</dd></div>
                  <div><dt>球员归属</dt><dd>{attributed} / {bundle.events.length} 事件</dd></div>
                  <div><dt>xG 覆盖</dt><dd>{xgShots.length} / {shots.length} 射门</dd></div>
                </dl>
                <p>{bundle.source.attribution ?? bundle.source.provider}</p>
              </section>
              {teamComparison && (
                <section className="panel">
                  <span className="eyebrow">TEAM SNAPSHOT</span>
                  <div className="heading-with-tip"><h3>双方事件对照</h3><TermTip term="xG" align="right" /></div>
                  <div className="match-compare-strip">
                    <div className="match-compare-head">
                      <span>{teamComparison.home.name}</span>
                      <span>指标</span>
                      <span>{teamComparison.away.name}</span>
                    </div>
                    <div className="match-compare-row"><b>{teamComparison.home.passes}</b><span>传球数</span><b>{teamComparison.away.passes}</b></div>
                    <div className="match-compare-row"><b>{teamComparison.home.passRate}</b><span>传球成功率</span><b>{teamComparison.away.passRate}</b></div>
                    <div className="match-compare-row"><b>{teamComparison.home.shots}</b><span>射门数</span><b>{teamComparison.away.shots}</b></div>
                    <div className="match-compare-row"><b>{teamComparison.home.xg}</b><span>已知 xG</span><b>{teamComparison.away.xg}</b></div>
                  </div>
                </section>
              )}
              <section className="panel">
                <span className="eyebrow">MATCH / ACTIONS</span>
                <h3>事件摘要</h3>
                <dl className="settings-list">
                  <div><dt>传球</dt><dd>{passes.length}</dd></div>
                  <div><dt>射门</dt><dd>{shots.length}</dd></div>
                  <div><dt>已知 xG 总计</dt><dd>{xgShots.length ? xgShots.reduce((sum, event) => sum + (event.xg ?? 0), 0).toFixed(2) : '未提供'}</dd></div>
                </dl>
                <p className="panel-footnote">只汇总已导入事件；未知结果和缺失 xG 均不当作零表现。</p>
              </section>
            </aside>
          </div>

          <section className="panel">
            <span className="eyebrow">EVENT / TIMELINE</span>
            <h3>比赛事件时间线</h3>
            <p>时间线坐标按持球方从左向右进攻记录，球场高亮与传球/射门叠加会按主客真实进攻方向映射；点击任意行可在球场上高亮轨迹。</p>
            <div className="event-filters">
              <label>
                类型
                <select aria-label="筛选事件类型" value={kindFilter} onChange={e => setKindFilter(e.target.value as 'all' | MatchEvent['kind'])}>
                  <option value="all">全部事件</option>
                  {(Object.keys(labels) as Array<MatchEvent['kind']>).map(kind => (
                    <option key={kind} value={kind}>{labels[kind]}</option>
                  ))}
                </select>
              </label>
              <label>
                球队
                <select aria-label="筛选球队" value={teamFilter} onChange={e => setTeamFilter(e.target.value as 'all' | 'home' | 'away')}>
                  <option value="all">双方球队</option>
                  <option value="home">{bundle.teams.find(t => t.id === bundle.match.homeTeamId)?.name ?? '主队'}</option>
                  <option value="away">{bundle.teams.find(t => t.id === bundle.match.awayTeamId)?.name ?? '客队'}</option>
                </select>
              </label>
              <span>展示前 {Math.min(200, sortedEvents.length)} / {sortedEvents.length} 个事件</span>
            </div>
            <div className="event-list">
              {sortedEvents.slice(0, 200).map(event => (
                <button
                  type="button"
                  key={event.id}
                  aria-pressed={selectedEventId === event.id}
                  className={`event-item ${selectedEventId === event.id ? 'is-selected' : ''}`}
                  onClick={() => setSelectedEventId(prev => (prev === event.id ? null : event.id))}
                >
                  <time>{formatClock(event.second)}</time>
                  <b>{labels[event.kind]}</b>
                  <span>{names.get(event.playerId ?? '') ?? '球员未标识'} · {event.outcome === 'success' ? '成功' : event.outcome === 'failure' ? '失败' : '结果未标识'} · ({event.start.x.toFixed(1)}, {event.start.y.toFixed(1)})</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
