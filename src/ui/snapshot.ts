import { toBlob } from 'html-to-image'

export async function snapshotPng(el: HTMLElement, opts: { skipFonts: boolean }): Promise<Blob | null> {
  const root = el.closest('.flow') ?? el
  const bg = getComputedStyle(root).getPropertyValue('--f-bg').trim() || getComputedStyle(document.body).backgroundColor
  const width = el.scrollWidth
  const height = el.scrollHeight
  return toBlob(el, {
    width,
    height,
    pixelRatio: 2,
    backgroundColor: bg,
    skipFonts: opts.skipFonts,
    style: { width: `${width}px`, height: `${height}px`, overflow: 'visible' },
    filter: (n) => !(n instanceof HTMLElement && n.classList.contains('no-snap')),
  })
}

export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}
