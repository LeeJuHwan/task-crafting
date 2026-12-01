export function TextGenerate({ text, className }: { text: string; delay?: number; className?: string }) {
  return <span className={className}>{text}</span>
}
