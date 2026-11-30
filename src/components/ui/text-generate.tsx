import { motion } from 'motion/react'

/** Aceternity Text Generate Effect: 단어가 흐릿하게 떠오르며 한 단어씩 써진다 */
export function TextGenerate({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const words = text.split(' ')
  return (
    <span className={className} aria-label={text}>
      {words.map((w, i) => (
        <motion.span
          key={i + w}
          aria-hidden="true"
          style={{ display: 'inline-block', whiteSpace: 'pre' }}
          initial={{ opacity: 0, filter: 'blur(6px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.35, delay: delay + i * 0.035, ease: [0.2, 0, 0, 1] }}
        >
          {w + (i < words.length - 1 ? ' ' : '')}
        </motion.span>
      ))}
    </span>
  )
}
