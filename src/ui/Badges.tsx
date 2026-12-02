import { IconCheck } from '@tabler/icons-react'
import { t } from '../i18n'

export function DoneCheck({ className = '', label }: { className?: string; label?: string }) {
  return (
    <span className={`chk ${className}`} role="img" aria-label={label ?? t('완료')}>
      <IconCheck size={12} stroke={3.2} />
    </span>
  )
}

export function MarkTags({ marks }: { marks: { id: string; name: string; emoji?: string; meaning: string }[] }) {
  if (!marks.length) return null
  return (
    <span className="mark-tags">
      {marks.map((m) => (
        <span key={m.id} className={`mark-tag m-${m.meaning}`} title={m.name}>
          {m.emoji && <span className="e">{m.emoji}</span>}
          <span className="n">{m.name}</span>
        </span>
      ))}
    </span>
  )
}
