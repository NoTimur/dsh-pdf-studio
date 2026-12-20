/** PDF.js canvases: the main page renderer and lazy page thumbnails. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { PDFDocumentProxy, RenderTask } from './pdf'
import { renderPageToCanvas } from './pdf'

export interface PageSize {
  width: number
  height: number
}

/** Observe an element's content width with ResizeObserver. The callback ref tolerates late mounting. */
export function useElementWidth<T extends HTMLElement>(): [(element: T | null) => void, number] {
  const [element, setElement] = useState<T | null>(null)
  const [width, setWidth] = useState(0)
  const ref = useCallback((node: T | null) => { setElement(node) }, [])
  useEffect(() => {
    if (element === null) return
    const update = (next: number): void => {
      const rounded = Math.round(next)
      setWidth(current => current === rounded ? current : rounded)
    }
    update(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') {
      const onResize = (): void => { update(element.clientWidth) }
      window.addEventListener('resize', onResize)
      return () => { window.removeEventListener('resize', onResize) }
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry !== undefined) update(entry.contentRect.width)
    })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [element])
  return [ref, width]
}

interface PageRenderState {
  canvasRef: RefObject<HTMLCanvasElement>
  size: PageSize | null
  error: unknown
}

/** Render one page at a CSS width, cancelling stale work on unmount or dependency change. */
export function usePdfPageRender(doc: PDFDocumentProxy | null, pageNumber: number, cssWidth: number, attempt = 0): PageRenderState {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<PageSize | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    setSize(null)
    setError(null)
    if (doc === null || cssWidth <= 0) return
    let cancelled = false
    let settled = false
    let task: RenderTask | undefined
    void (async () => {
      try {
        const page = await doc.getPage(pageNumber)
        if (cancelled) return
        const canvas = canvasRef.current
        if (canvas === null) return
        const result = renderPageToCanvas(page, canvas, cssWidth)
        task = result.task
        setSize({ width: result.cssWidth, height: result.cssHeight })
        await task.promise
        settled = true
      } catch (caught) {
        settled = true
        if (cancelled) return
        if ((caught as { name?: string }).name === 'RenderingCancelledException') return
        setError(caught)
      }
    })()
    return () => {
      cancelled = true
      if (task !== undefined && !settled) task.cancel()
    }
  }, [doc, pageNumber, cssWidth, attempt])
  return { canvasRef, size, error }
}

/** A lazy thumbnail that starts rendering only when it comes near the page list viewport. */
export function PageThumbnail({ doc, pageNumber, width, ratio }: {
  doc: PDFDocumentProxy | null
  pageNumber: number
  width: number
  ratio: number
}) {
  const holderRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const element = holderRef.current
    if (element === null) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '320px' })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [])
  const { canvasRef, size, error } = usePdfPageRender(visible ? doc : null, pageNumber, width)
  return (
    <div ref={holderRef} className="pdfs-thumb-render" style={{ aspectRatio: `${Math.max(0.1, ratio)}` }}>
      <canvas ref={canvasRef} className="pdfs-canvas" aria-hidden="true" />
      {size === null && error === null && <span className="pdfs-thumb-skeleton" aria-hidden="true" />}
      {error !== null && <span className="pdfs-thumb-error" aria-hidden="true">!</span>}
    </div>
  )
}
