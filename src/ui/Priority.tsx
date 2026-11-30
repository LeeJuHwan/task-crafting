/** 우선순위 등급 표시. level 0이 가장 급하다 */
export function PrioBadge({ name, level }: { name: string; level: number }) {
  return (
    <span className={`prio-b l${Math.min(level, 3)}`}>
      <i aria-hidden="true" className="bars">
        {[0, 1, 2].map((k) => (
          <b key={k} className={k < 3 - Math.min(level, 2) ? 'on' : ''} />
        ))}
      </i>
      {name}
    </span>
  )
}
