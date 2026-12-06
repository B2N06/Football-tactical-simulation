interface RadarAxis {
  label: string
  value: number
}

export function RadarChart({ axes, ariaLabel }: { axes: RadarAxis[]; ariaLabel: string }) {
  const cx = 140
  const cy = 124
  const radius = 78
  const count = axes.length

  const pointAt = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / count
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    }
  }

  const polygonPoints = (ratios: number[]) =>
    ratios
      .map((ratio, index) => {
        const pt = pointAt(index, ratio)
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
      })
      .join(' ')

  const valueRatios = axes.map((axis) => Math.max(0.05, Math.min(1, axis.value / 100)))
  const labelAnchor = (index: number) => {
    const pt = pointAt(index, 1.24)
    const textAnchor: 'middle' | 'start' | 'end' =
      Math.abs(pt.x - cx) < 12 ? 'middle' : pt.x > cx ? 'start' : 'end'
    return { ...pt, textAnchor }
  }

  return (
    <svg className="radar-svg" viewBox="0 0 280 250" role="img" aria-label={ariaLabel}>
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          className="radar-grid-ring"
          points={polygonPoints(Array(count).fill(ring))}
        />
      ))}
      {axes.map((axis, index) => {
        const end = pointAt(index, 1)
        const lbl = labelAnchor(index)
        return (
          <g key={axis.label}>
            <line className="radar-spoke" x1={cx} y1={cy} x2={end.x.toFixed(1)} y2={end.y.toFixed(1)} />
            <text className="radar-axis-label" x={lbl.x.toFixed(1)} y={lbl.y.toFixed(1)} textAnchor={lbl.textAnchor}>
              {axis.label}
            </text>
            <text className="radar-axis-value" x={lbl.x.toFixed(1)} y={(lbl.y + 12).toFixed(1)} textAnchor={lbl.textAnchor}>
              {Math.round(axis.value)}
            </text>
          </g>
        )
      })}
      <polygon className="radar-area" points={polygonPoints(valueRatios)} />
      {valueRatios.map((ratio, index) => {
        const pt = pointAt(index, ratio)
        return <circle key={axes[index].label} className="radar-vertex" cx={pt.x.toFixed(1)} cy={pt.y.toFixed(1)} r="3.5" />
      })}
    </svg>
  )
}
