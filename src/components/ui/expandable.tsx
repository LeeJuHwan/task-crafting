import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'

export function Expandable({ title, summary, children, defaultOpen = false, muted = false, open: openProp, onOpenChange }: { title: string; summary?: string; children: ReactNode; defaultOpen?: boolean; muted?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [openState, setOpenState] = useState(defaultOpen)
  const open = openProp ?? openState
  const setOpen = (v: boolean) => {
    setOpenState(v)
    onOpenChange?.(v)
  }
  return (
    <div className={`expandable ${open ? 'open' : ''}`}>
      <button type="button" className="exp-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="exp-t">{title}</span>
        {!open && summary && <span className={`exp-s ${muted ? 'muted' : ''}`}>{summary}</span>}
        <motion.span className="exp-ch" aria-hidden="true" animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.2 }}>
          ›
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="exp-b" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}>
            <div className="exp-in">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
