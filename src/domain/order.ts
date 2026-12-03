/** Moves the item with id `from` to the place of the item with id `to`, keeping everything else in order. */
export function moveById<T extends { id: string }>(list: T[], from: string, to: string): T[] {
  const i = list.findIndex((x) => x.id === from)
  const j = list.findIndex((x) => x.id === to)
  if (i < 0 || j < 0) return list
  const next = [...list]
  const [x] = next.splice(i, 1)
  next.splice(j, 0, x)
  return next
}
