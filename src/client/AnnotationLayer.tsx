/** Live annotation layer drawn over the annotation-free PDF preview. */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { sourceUrl } from './api'
import { FONT_FAMILY_CSS, type Point, type Rect, type Tool, type ToolDefaults } from './editor-types'
import type { PdfStudioLocaleKey, PdfStudioTranslate } from './locales'
import { pageDisplaySize, resizeAnnotation, translateAnnotation } from '../shared/model'
import type { Annotation, PageInfo } from '../shared/types'

const TYPE_KEYS: Record<Annotation['type'], PdfStudioLocaleKey> = {
  text: 'inspector.typeText',
  highlight: 'inspector.typeHighlight',
  rect: 'inspector.typeRect',
  ink: 'inspector.typeInk',
  image: 'inspector.typeImage',
  strike: 'inspector.typeStrike',
  underline: 'inspector.typeUnderline',
  note: 'inspector.typeNote',
  redact: 'inspector.typeRedact',
}

function typeLabel(t: PdfStudioTranslate, type: Annotation['type']): string {
  return t(TYPE_KEYS[type])
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function snap(value: number): number {
  return Math.round(value * 10) / 10
}

function pointString(points: ReadonlyArray<readonly [number, number]>): string {
  return points.map(([x, y]) => `${snap(x)},${snap(y)}`).join(' ')
}

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const HANDLES: ReadonlyArray<{ key: Handle; x: number; y: number; cursor: string }> = [
  { key: 'nw', x: 0, y: 0, cursor: 'nwse-resize' },
  { key: 'n', x: 0.5, y: 0, cursor: 'ns-resize' },
  { key: 'ne', x: 1, y: 0, cursor: 'nesw-resize' },
  { key: 'e', x: 1, y: 0.5, cursor: 'ew-resize' },
  { key: 'se', x: 1, y: 1, cursor: 'nwse-resize' },
  { key: 's', x: 0.5, y: 1, cursor: 'ns-resize' },
  { key: 'sw', x: 0, y: 1, cursor: 'nesw-resize' },
  { key: 'w', x: 0, y: 0.5, cursor: 'ew-resize' },
]

type Gesture =
  | { kind: 'rect'; tool: 'highlight' | 'rect' | 'strike' | 'underline' | 'redact'; pointerId: number; start: Point; current: Point }
  | { kind: 'ink'; pointerId: number; points: Point[] }
  | { kind: 'move'; pointerId: number; annotation: Annotation; start: Point; current: Annotation }
  | { kind: 'resize'; pointerId: number; annotation: Annotation; handle: Handle; start: Point; current: Annotation }

export interface AnnotationLayerProps {
  t: PdfStudioTranslate
  projectId: string
  page: PageInfo
  scale: number
  annotations: Annotation[]
  selectedId: string | null
  editingId: string | null
  tool: Tool
  defaults: ToolDefaults
  interactive: boolean
  onSelect: (id: string | null) => void
  onStartEdit: (id: string) => void
  onCancelEdit: () => void
  onFinishEdit: (id: string, text: string) => void
  onCreateText: (point: Point) => void
  onCreateHighlight: (rect: Rect) => void
  onCreateRect: (rect: Rect) => void
  onCreateInk: (points: Point[]) => void
  onCreateStrike: (rect: Rect) => void
  onCreateUnderline: (rect: Rect) => void
  onCreateRedact: (rect: Rect) => void
  onCreateNote: (point: Point) => void
  onRequestImage: (point: Point) => void
  onCommitAnnotation: (annotation: Annotation) => void
}

/** Draws annotations and handles every direct manipulation on the current page. */
export function AnnotationLayer({
  t,
  projectId,
  page,
  scale,
  annotations,
  selectedId,
  editingId,
  tool,
  defaults,
  interactive,
  onSelect,
  onStartEdit,
  onCancelEdit,
  onFinishEdit,
  onCreateText,
  onCreateHighlight,
  onCreateRect,
  onCreateInk,
  onCreateStrike,
  onCreateUnderline,
  onCreateRedact,
  onCreateNote,
  onRequestImage,
  onCommitAnnotation,
}: AnnotationLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null)
  const [gesture, setGestureState] = useState<Gesture | null>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const setGesture = useCallback((next: Gesture | null) => {
    gestureRef.current = next
    setGestureState(next)
  }, [])
  const display = pageDisplaySize(page)
  const width = display.width
  const height = display.height

  useEffect(() => {
    if (gestureRef.current !== null) setGesture(null)
  }, [tool, page.id, editingId, interactive, setGesture])

  const toPoint = useCallback((event: { clientX: number; clientY: number }): Point => {
    const rect = layerRef.current?.getBoundingClientRect()
    if (rect === undefined) return { x: 0, y: 0 }
    return {
      x: snap(clamp((event.clientX - rect.left) / scale, 0, width)),
      y: snap(clamp((event.clientY - rect.top) / scale, 0, height)),
    }
  }, [height, scale, width])

  const beginMove = useCallback((event: ReactPointerEvent<HTMLDivElement>, annotation: Annotation) => {
    if (!interactive || editingId !== null || tool !== 'select') return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    onSelect(annotation.id)
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer capture is best-effort */ }
    setGesture({
      kind: 'move',
      pointerId: event.pointerId,
      annotation,
      start: toPoint(event),
      current: annotation,
    })
  }, [editingId, interactive, onSelect, setGesture, t, toPoint, tool])

  const beginResize = useCallback((event: ReactPointerEvent<HTMLSpanElement>, annotation: Annotation, handle: Handle) => {
    if (!interactive) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer capture is best-effort */ }
    setGesture({
      kind: 'resize',
      pointerId: event.pointerId,
      annotation,
      handle,
      start: toPoint(event),
      current: annotation,
    })
  }, [interactive, setGesture, toPoint])

  const onLayerPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (tool === 'select' || editingId !== null) {
      if (tool === 'select') onSelect(null)
      return
    }
    const point = toPoint(event)
    event.preventDefault()
    if (tool === 'text') {
      onCreateText(point)
      return
    }
    if (tool === 'note') {
      onCreateNote(point)
      return
    }
    if (tool === 'image') {
      onRequestImage(point)
      return
    }
    if (tool === 'highlight' || tool === 'rect' || tool === 'strike' || tool === 'underline' || tool === 'redact') {
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer capture is best-effort */ }
      setGesture({ kind: 'rect', tool, pointerId: event.pointerId, start: point, current: point })
      return
    }
    if (tool === 'ink') {
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer capture is best-effort */ }
      setGesture({ kind: 'ink', pointerId: event.pointerId, points: [point] })
    }
  }, [editingId, interactive, onCreateNote, onCreateText, onRequestImage, onSelect, setGesture, t, toPoint, tool])

  const onLayerPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const active = gestureRef.current
    if (active === null || active.pointerId !== event.pointerId) return
    const point = toPoint(event)
    if (active.kind === 'rect') {
      setGesture({ ...active, current: point })
      return
    }
    if (active.kind === 'ink') {
      const points = active.points
      const last = points[points.length - 1]
      if (last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) < 0.8) return
      setGesture({ ...active, points: [...points, point] })
      return
    }
    if (active.kind === 'move') {
      const minX = Math.min(active.annotation.x, 0)
      const minY = Math.min(active.annotation.y, 0)
      const maxX = Math.max(active.annotation.x, width - active.annotation.width)
      const maxY = Math.max(active.annotation.y, height - active.annotation.height)
      const nextX = clamp(active.annotation.x + point.x - active.start.x, minX, maxX)
      const nextY = clamp(active.annotation.y + point.y - active.start.y, minY, maxY)
      const dx = snap(nextX - active.annotation.x)
      const dy = snap(nextY - active.annotation.y)
      if (dx === 0 && dy === 0 && active.current === active.annotation) return
      setGesture({ ...active, current: translateAnnotation(active.annotation, dx, dy) })
      return
    }
    const base = active.annotation
    const minimumWidth = base.type === 'text' ? Math.min(24, base.width) : 4
    const minimumHeight = base.type === 'text' ? Math.min(12, base.height) : 4
    let left = base.x
    let top = base.y
    let right = base.x + base.width
    let bottom = base.y + base.height
    const dx = point.x - active.start.x
    const dy = point.y - active.start.y
    if (active.handle.includes('w')) left = clamp(base.x + dx, 0, right - minimumWidth)
    if (active.handle.includes('e')) right = clamp(base.x + base.width + dx, left + minimumWidth, width)
    if (active.handle.includes('n')) top = clamp(base.y + dy, 0, bottom - minimumHeight)
    if (active.handle.includes('s')) bottom = clamp(base.y + base.height + dy, top + minimumHeight, height)
    const nextBounds = { x: snap(left), y: snap(top), width: snap(right - left), height: snap(bottom - top) }
    setGesture({ ...active, current: resizeAnnotation(base, nextBounds) })
  }, [height, setGesture, toPoint, width])

  const finishGesture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const active = gestureRef.current
    if (active === null || active.pointerId !== event.pointerId) return
    setGesture(null)
    if (event.type === 'pointercancel') return
    if (active.kind === 'rect') {
      const rect = {
        x: snap(Math.min(active.start.x, active.current.x)),
        y: snap(Math.min(active.start.y, active.current.y)),
        width: snap(Math.abs(active.current.x - active.start.x)),
        height: snap(Math.abs(active.current.y - active.start.y)),
      }
      if (active.tool === 'strike' || active.tool === 'underline') {
        if (rect.width < 3) return
        const rule = { ...rect, height: Math.max(2, rect.height) }
        if (active.tool === 'strike') onCreateStrike(rule)
        else onCreateUnderline(rule)
        return
      }
      if (rect.width < 3 || rect.height < 3) return
      if (active.tool === 'highlight') onCreateHighlight(rect)
      else if (active.tool === 'redact') onCreateRedact(rect)
      else onCreateRect(rect)
      return
    }
    if (active.kind === 'ink') {
      if (active.points.length >= 2) onCreateInk(active.points)
      return
    }
    const before = active.annotation
    const after = active.current
    if (active.kind === 'move') {
      if (before.x !== after.x || before.y !== after.y) onCommitAnnotation(after)
      return
    }
    if (before.x !== after.x || before.y !== after.y || before.width !== after.width || before.height !== after.height) {
      onCommitAnnotation(after)
    }
  }, [onCommitAnnotation, onCreateHighlight, onCreateInk, onCreateRect, onCreateRedact, onCreateStrike, onCreateUnderline, setGesture])

  const current = (annotation: Annotation): Annotation => {
    if (gesture !== null && (gesture.kind === 'move' || gesture.kind === 'resize') && gesture.current.id === annotation.id) return gesture.current
    return annotation
  }

  const selected = selectedId !== null ? annotations.find(annotation => annotation.id === selectedId) ?? null : null
  const selectedView = selected !== null ? current(selected) : null
  const editing = editingId !== null ? annotations.find(annotation => annotation.id === editingId && annotation.type === 'text') ?? null : null
  const rectDraft = gesture?.kind === 'rect' ? {
    x: Math.min(gesture.start.x, gesture.current.x),
    y: Math.min(gesture.start.y, gesture.current.y),
    width: Math.abs(gesture.current.x - gesture.start.x),
    height: Math.abs(gesture.current.y - gesture.start.y),
  } : null
  const inkDraft = gesture?.kind === 'ink' ? gesture.points : null

  const selectedBounds = useMemo(() => {
    if (selectedView === null) return null
    return { x: selectedView.x, y: selectedView.y, width: selectedView.width, height: selectedView.height }
  }, [selectedView])

  return (
    <div
      ref={layerRef}
      className={`pdfs-ann-layer pdfs-tool-${tool}${interactive ? '' : ' pdfs-ann-inert'}${editing !== null ? ' pdfs-ann-editing' : ''}`}
      style={{ touchAction: tool === 'select' || editing !== null ? 'auto' : 'none' }}
      onPointerDown={onLayerPointerDown}
      onPointerMove={onLayerPointerMove}
      onPointerUp={finishGesture}
      onPointerCancel={finishGesture}
    >
      {annotations.map(annotation => {
        if (annotation.id === editingId) return null
        const view = current(annotation)
        return <AnnotationView key={annotation.id} annotation={view} scale={scale} projectId={projectId} pageWidth={width} pageHeight={height} />
      })}

      {rectDraft !== null && (
        <span
          className="pdfs-draft-shape"
          style={{
            left: `${rectDraft.x * scale}px`,
            top: `${rectDraft.y * scale}px`,
            width: `${rectDraft.width * scale}px`,
            height: `${rectDraft.height * scale}px`,
            ...(gesture?.kind === 'rect' && gesture.tool === 'highlight'
              ? { background: defaults.highlight.color, opacity: defaults.highlight.opacity }
              : gesture?.kind === 'rect' && gesture.tool === 'redact'
                ? { background: defaults.redact.fillColor, opacity: defaults.redact.opacity }
                : gesture?.kind === 'rect' && (gesture.tool === 'strike' || gesture.tool === 'underline')
                  ? {
                      background: gesture.tool === 'strike' ? defaults.strike.color : defaults.underline.color,
                      opacity: gesture.tool === 'strike' ? defaults.strike.opacity : defaults.underline.opacity,
                    }
                  : {
                      border: `${Math.max(1, defaults.rect.strokeWidth * scale)}px solid ${defaults.rect.strokeColor}`,
                      background: defaults.rect.fillColor ?? 'transparent',
                      opacity: defaults.rect.opacity,
                    }),
          }}
        />
      )}
      {inkDraft !== null && (
        <svg className="pdfs-draft-ink" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={pointString(inkDraft.map(point => [point.x, point.y]))} fill="none" stroke={defaults.ink.color}
            strokeWidth={defaults.ink.strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity={defaults.ink.opacity} />
        </svg>
      )}

      {interactive && tool === 'select' && annotations.map(annotation => {
        const view = current(annotation)
        return (
          <div
            key={`hit-${annotation.id}`}
            className="pdfs-ann-hit"
            role="button"
            tabIndex={0}
            aria-label={`${t('inspector.selected', { type: typeLabel(t, annotation.type) })}`}
            style={{
              left: `${view.x * scale}px`,
              top: `${view.y * scale}px`,
              width: `${Math.max(1, view.width * scale)}px`,
              height: `${Math.max(1, view.height * scale)}px`,
            }}
            onPointerDown={event => beginMove(event, annotation)}
            onDoubleClick={(event) => {
              if (annotation.type !== 'text') return
              event.stopPropagation()
              onStartEdit(annotation.id)
            }}
            onFocus={() => { if (selectedId !== annotation.id) onSelect(annotation.id) }}
            onKeyDown={(event) => {
              if (annotation.type === 'text' && event.key === 'Enter') {
                event.preventDefault()
                onStartEdit(annotation.id)
              }
            }}
          />
        )
      })}

      {selectedBounds !== null && selectedView !== null && tool === 'select' && editingId === null && (
        <div
          className="pdfs-selection"
          style={{
            left: `${selectedBounds.x * scale}px`,
            top: `${selectedBounds.y * scale}px`,
            width: `${Math.max(1, selectedBounds.width * scale)}px`,
            height: `${Math.max(1, selectedBounds.height * scale)}px`,
          }}
        >
          {HANDLES.map(handle => (
            <span
              key={handle.key}
              className={`pdfs-handle pdfs-handle-${handle.key}`}
              style={{ left: `${handle.x * 100}%`, top: `${handle.y * 100}%`, cursor: handle.cursor }}
              onPointerDown={event => beginResize(event, selectedView, handle.key)}
              aria-hidden="true"
            />
          ))}
        </div>
      )}

      {editing !== null && editing.type === 'text' && (
        <TextEditorOverlay
          key={editing.id}
          annotation={editing}
          scale={scale}
          t={t}
          onCancel={onCancelEdit}
          onCommit={text => onFinishEdit(editing.id, text)}
        />
      )}
    </div>
  )
}

function AnnotationView({ annotation, scale, projectId, pageWidth, pageHeight }: {
  annotation: Annotation
  scale: number
  projectId: string
  pageWidth: number
  pageHeight: number
}) {
  const style = {
    left: `${annotation.x * scale}px`,
    top: `${annotation.y * scale}px`,
    width: `${annotation.width * scale}px`,
    height: `${annotation.height * scale}px`,
  }
  if (annotation.type === 'text') {
    return (
      <div
        className="pdfs-ann pdfs-ann-text"
        style={{
          ...style,
          ...annotation.background === undefined ? { height: 'auto' } : { background: annotation.background },
          fontSize: `${annotation.fontSize * scale}px`,
          lineHeight: 1.35,
          color: annotation.color,
          fontFamily: FONT_FAMILY_CSS[annotation.fontFamily ?? 'sans'],
          fontWeight: annotation.bold === true ? 700 : 400,
          fontStyle: annotation.italic === true ? 'italic' : 'normal',
          textDecorationLine: [
            annotation.underline === true ? 'underline' : '',
            annotation.strikethrough === true ? 'line-through' : '',
          ].filter(Boolean).join(' ') || 'none',
          textAlign: annotation.align ?? 'left',
          opacity: annotation.opacity ?? 1,
        }}
      >
        {annotation.text}
      </div>
    )
  }
  if (annotation.type === 'highlight') {
    return (
      <span
        className="pdfs-ann pdfs-ann-highlight"
        style={{ ...style, background: annotation.color, opacity: annotation.opacity ?? 0.38 }}
      />
    )
  }
  if (annotation.type === 'rect') {
    return (
      <span
        className="pdfs-ann pdfs-ann-rect"
        style={{
          ...style,
          border: annotation.strokeWidth > 0 ? `${annotation.strokeWidth * scale}px solid ${annotation.strokeColor}` : 'none',
          background: annotation.fillColor ?? 'transparent',
          opacity: annotation.opacity ?? 1,
        }}
      />
    )
  }
  if (annotation.type === 'ink') {
    return (
      <svg className="pdfs-ann pdfs-ann-ink" viewBox={`0 0 ${pageWidth} ${pageHeight}`} preserveAspectRatio="none" aria-hidden="true">
        <polyline
          points={pointString(annotation.points.map(point => [point[0], point[1]]))}
          fill="none"
          stroke={annotation.color}
          strokeWidth={annotation.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={annotation.opacity ?? 1}
        />
      </svg>
    )
  }
  if (annotation.type === 'strike' || annotation.type === 'underline') {
    const thickness = Math.max(0.5, annotation.strokeWidth * scale)
    return (
      <span
        className="pdfs-ann"
        style={{
          ...style,
          backgroundImage: `linear-gradient(${annotation.color}, ${annotation.color})`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `100% ${thickness}px`,
          backgroundPosition: annotation.type === 'strike' ? '0 50%' : '0 100%',
          opacity: annotation.opacity ?? 1,
        }}
      />
    )
  }
  if (annotation.type === 'note') {
    return (
      <div
        className="pdfs-ann pdfs-ann-note"
        title={annotation.text}
        style={{ ...style, background: annotation.color, borderRadius: `${4 * scale}px`, opacity: annotation.opacity ?? 1 }}
      >
        <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
          <path d="M5 3h9l5 5v13H5z" fill="rgba(255,255,255,.28)" />
          <path d="M7 11h10M7 15h7" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </div>
    )
  }
  if (annotation.type === 'redact') {
    return (
      <span
        className="pdfs-ann pdfs-ann-redact"
        style={{ ...style, background: annotation.fillColor, outline: '1.5px dashed #e5484d', outlineOffset: '-1px' }}
      />
    )
  }
  return (
    <img
      className="pdfs-ann pdfs-ann-image"
      src={sourceUrl(projectId, annotation.sourceId)}
      alt=""
      draggable={false}
      style={{ ...style, opacity: annotation.opacity ?? 1 }}
    />
  )
}

function TextEditorOverlay({ annotation, scale, t, onCancel, onCommit }: {
  annotation: Extract<Annotation, { type: 'text' }>
  scale: number
  t: PdfStudioTranslate
  onCancel: () => void
  onCommit: (text: string) => void
}) {
  const [text, setText] = useState(annotation.text)
  const ref = useRef<HTMLTextAreaElement>(null)
  const cancelled = useRef(false)

  useEffect(() => {
    const element = ref.current
    if (element === null) return
    element.focus({ preventScroll: true })
    element.select()
  }, [])

  useLayoutEffect(() => {
    const element = ref.current
    if (element === null) return
    element.style.height = 'auto'
    element.style.height = `${Math.max(annotation.fontSize * scale * 1.35, element.scrollHeight)}px`
  }, [text, scale, annotation.fontSize])

  return (
    <textarea
      ref={ref}
      className="pdfs-text-editor"
      aria-label={t('textEdit.label')}
      placeholder={t('textEdit.placeholder')}
      value={text}
      spellCheck={false}
      style={{
        left: `${annotation.x * scale}px`,
        top: `${annotation.y * scale}px`,
        width: `${annotation.width * scale}px`,
        fontSize: `${annotation.fontSize * scale}px`,
        lineHeight: 1.35,
        color: annotation.color,
        ...annotation.background === undefined ? {} : { backgroundColor: annotation.background },
        fontFamily: FONT_FAMILY_CSS[annotation.fontFamily ?? 'sans'],
        fontWeight: annotation.bold === true ? 700 : 400,
        fontStyle: annotation.italic === true ? 'italic' : 'normal',
        textDecorationLine: [
          annotation.underline === true ? 'underline' : '',
          annotation.strikethrough === true ? 'line-through' : '',
        ].filter(Boolean).join(' ') || 'none',
        textAlign: annotation.align ?? 'left',
        opacity: annotation.opacity ?? 1,
      }}
      onChange={event => { setText(event.target.value) }}
      onPointerDown={event => { event.stopPropagation() }}
      onDoubleClick={event => { event.stopPropagation() }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          cancelled.current = true
          onCancel()
          return
        }
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
      onBlur={() => {
        if (cancelled.current) {
          cancelled.current = false
          return
        }
        onCommit(text)
      }}
    />
  )
}
