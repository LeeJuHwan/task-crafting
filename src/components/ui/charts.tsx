import { motion } from 'motion/react'
import { useId, useState, type ReactNode } from 'react'

/** 몇 주 추이를 선과 면으로. 마우스를 올리면 그 주 값이 보인다. */
export function TrendArea({ values, labels, fmt, name }: { values: (number | null)[]; labels: string[]; fmt: (v: number) => string; name: string }) {
  const gid = useId()
  const [hover, setHover] = useState<number | null>(null)
  const W = 300
  const H = 96
  const P = { l: 8, r: 8, t: 14, b: 22 }
  const nums = values.map((v) => v ?? 0)
  const max = Math.max(1, ...nums) * 1.15
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, values.length - 1)
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b)
  const pts = values.map((v, i) => (v == null ? null : ([x(i), y(v)] as const)))
  const known = pts.filter((p): p is readonly [number, number] => p != null)
  const line = known.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = known.length ? `${line} L${known[known.length - 1][0]},${H - P.b} L${known[0][0]},${H - P.b} Z` : ''
  const cur = hover ?? values.length - 1
  return (
    <div className="trend" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} 추이: ${values.map((v, i) => `${labels[i]} ${v == null ? '없음' : fmt(v)}`).join(', ')}`}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--f-series)" stopOpacity="0.32" />
            <stop offset="1" stopColor="var(--f-series)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} className="tr-base" />
        {area && <motion.path d={area} fill={`url(#${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />}
        {line && <motion.path d={line} className="tr-line" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: [0.2, 0, 0, 1] }} />}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t - 6} y2={H - P.b} className="tr-cross" />}
        {pts.map((p, i) =>
          p ? <circle key={i} cx={p[0]} cy={p[1]} r={i === cur ? 4.5 : 3} className={`tr-pt ${i === cur ? 'on' : ''}`} /> : null,
        )}
        {labels.map((l, i) => (
          <text key={i} x={x(i)} y={H - 5} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} className={`tr-lbl ${i === cur ? 'on' : ''}`}>
            {l}
          </text>
        ))}
        {values.map((_, i) => (
          <rect key={i} x={x(i) - (W / values.length) / 2} y={0} width={W / values.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hover != null && (
        <div className="tr-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(((pts[hover]?.[1] ?? H - P.b) - 8) / H) * 100}%` }}>
          <span>{labels[hover]} 주</span>
          <b>{values[hover] == null ? '기록 없음' : fmt(values[hover] as number)}</b>
        </div>
      )}
    </div>
  )
}

export interface DonutPart {
  name: string
  value: number
  color: string
}

/** 도넛. 조각 사이에 2px 틈을 둬서 색이 비슷해도 구분된다. */
export function Donut({ parts, size = 132, stroke = 16, center, sub, label }: { parts: DonutPart[]; size?: number; stroke?: number; center: ReactNode; sub?: string; label: string }) {
  const r = (size - stroke) / 2
  const C = 2 * Math.PI * r
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  const gap = parts.filter((p) => p.value > 0).length > 1 ? 3 : 0
  let acc = 0
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${Math.round((p.value / total) * 100)}%`).join(', ')}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--f-line)" strokeWidth={stroke} />
        {parts.map((p, i) => {
          const len = (p.value / total) * C
          const seg = Math.max(0, len - gap)
          const off = acc
          acc += len
          if (!p.value) return null
          return (
            <motion.circle
              key={p.name}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={p.color}
              strokeWidth={stroke}
              strokeDasharray={`${seg} ${C - seg}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              initial={{ strokeDashoffset: -off + seg }}
              animate={{ strokeDashoffset: -off }}
              transition={{ duration: 0.6, delay: i * 0.08, ease: [0.2, 0, 0, 1] }}
            >
              <title>
                {p.name} {Math.round((p.value / total) * 100)}%
              </title>
            </motion.circle>
          )
        })}
      </svg>
      <div className="donut-c">
        <b>{center}</b>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  )
}
