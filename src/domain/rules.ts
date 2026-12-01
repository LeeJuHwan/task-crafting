export function ruleSteps(text: string | undefined): string[] {
  const t = (text ?? '').trim()
  if (!t) return []
  const lines = t.split(/\n+/).map((x) => x.trim()).filter(Boolean)
  const parts = lines.length > 1 ? lines : t.split(/,|그\s?다음(?:에|으로)?|→|>/)
  return parts.map((x) => x.replace(/^(예:|\d+[.)]|[-·•])\s*/, '').replace(/(이|가)?\s*먼저\.?$/, '').replace(/\.$/, '').trim()).filter(Boolean)
}
