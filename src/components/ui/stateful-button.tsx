import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'

/** Aceternity Stateful Button: 누르면 버튼 안에서 돌다가 끝나면 체크가 뜬다 */
export function StatefulButton({ onClick, children, className, disabled, doneLabel = '저장됨' }: { onClick: () => Promise<unknown> | void; children: ReactNode; className?: string; disabled?: boolean; doneLabel?: string }) {
  const [st, setSt] = useState<'idle' | 'busy' | 'done'>('idle')
  return (
    <button
      type="button"
      className={`stateful ${className ?? ''}`}
      disabled={disabled || st === 'busy'}
      data-state={st}
      onClick={() => {
        setSt('busy')
        const t = Date.now()
        void Promise.resolve(onClick())
          .then(() => new Promise((r) => window.setTimeout(r, Math.max(0, 380 - (Date.now() - t)))))
          .then(() => {
            setSt('done')
            window.setTimeout(() => setSt('idle'), 1300)
          })
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={st} className="sb-in" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.14 }}>
          {st === 'busy' ? <i className="sb-spin" aria-label="저장 중" /> : st === 'done' ? (
            <>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <motion.path d="M2.5 7.5 L5.8 10.5 L11.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
              </svg>
              {doneLabel}
            </>
          ) : (
            children
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
