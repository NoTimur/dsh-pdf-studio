/** Right-hand inspector for annotation styles, tool defaults, and page/document actions. */
import { useEffect, useState, type ReactNode } from 'react'
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconArrowDown,
  IconArrowUp,
  IconClose,
  IconCopy,
  IconInfo,
  IconPlus,
  IconRedact,
  IconRotateCcw,
  IconRotateCw,
  IconStrike,
  IconTrash,
  IconUnderline,
} from './icons'
import {
  COLOR_PRESETS,
  FONT_FAMILY_LABELS,
  HIGHLIGHT_PRESETS,
  TEXT_PRESETS,
  type HighlightStyle,
  type InkStyle,
  type RectStyle,
  type TextStyle,
  type Tool,
  type ToolDefaults,
} from './editor-types'
import type { PdfStudioTranslate } from './locales'
import { pageDisplaySize } from '../shared/model'
import { FONT_FAMILIES } from '../shared/types'
import type {
  Annotation,
  FontFamily,
  HighlightAnnotation,
  ImageAnnotation,
  InkAnnotation,
  NoteAnnotation,
  PageInfo,
  RectAnnotation,
  RedactAnnotation,
  StrikeAnnotation,
  TextAnnotation,
  UnderlineAnnotation,
} from '../shared/types'

interface InspectorProps {
  t: PdfStudioTranslate
  tool: Tool
  selected: Annotation | null
  defaults: ToolDefaults
  page: PageInfo | null
  pageIndex: number
  pageCount: number
  annotationCount: number
  redactionCount: number
  editing: boolean
  onClose: () => void
  onChangeSelected: (annotation: Annotation, coalesceKey?: string) => void
  onChangeDefaults: (defaults: ToolDefaults) => void
  onDeleteSelected: () => void
  onEditText: () => void
  onPickImage: () => void
  onRotatePage: (delta: number) => void
  onMovePage: (delta: -1 | 1) => void
  onDuplicatePage: () => void
  onDeletePage: () => void
  onAddBlankPage: () => void
  onOpenDetails: () => void
  onApplyRedactions: () => void
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pdfs-field">
      <span className="pdfs-field-label">{label}</span>
      <div className="pdfs-field-control">{children}</div>
    </div>
  )
}

function hexToHsl(value: string): [number, number, number] {
  const clean = value.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [0, 0, 0]
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  let hue = 0
  let saturation = 0
  if (max !== min) {
    const delta = max - min
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0)
    else if (max === g) hue = (b - r) / delta + 2
    else hue = (r - g) / delta + 4
    hue *= 60
  }
  return [Math.round(hue), Math.round(saturation * 100), Math.round(lightness * 100)]
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100
  const l = lightness / 100
  const h = ((hue % 360) + 360) % 360 / 360
  if (s === 0) {
    const value = Math.round(l * 255).toString(16).padStart(2, '0')
    return `#${value}${value}${value}`
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (offset: number): string => {
    let t = h + offset
    if (t < 0) t += 1
    if (t > 1) t -= 1
    const value = t < 1 / 6 ? p + (q - p) * 6 * t
      : t < 1 / 2 ? q
        : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6
          : p
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(1 / 3)}${channel(0)}${channel(-1 / 3)}`
}

function ColorField({ t, label, value, presets, onChange }: {
  t: PdfStudioTranslate
  label: string
  value: string
  presets: readonly string[]
  onChange: (color: string) => void
}) {
  const normalized = value.toLowerCase()
  const [open, setOpen] = useState(false)
  const [hsl, setHsl] = useState<[number, number, number]>(() => hexToHsl(value))
  useEffect(() => {
    if (!open) setHsl(hexToHsl(value))
  }, [value, open])
  const apply = (next: [number, number, number]): void => {
    setHsl(next)
    onChange(hslToHex(next[0], next[1], next[2]))
  }
  const customActive = !presets.some(color => color.toLowerCase() === normalized)
  return (
    <Field label={label}>
      <div className="pdfs-color-row">
        <div className="pdfs-swatches" role="group" aria-label={label}>
          {presets.map(color => (
            <button
              key={color}
              type="button"
              className={`pdfs-swatch${normalized === color ? ' is-active' : ''}`}
              style={{ background: color }}
              aria-label={`${label} ${color}`}
              aria-pressed={normalized === color}
              title={color}
              onClick={() => { setOpen(false); onChange(color) }}
            />
          ))}
        </div>
        <button
          type="button"
          className={`pdfs-color-custom${customActive || open ? ' is-active' : ''}`}
          style={{ background: value }}
          aria-label={t('inspector.customColor')}
          aria-expanded={open}
          title={t('inspector.customColor')}
          onClick={() => {
            setHsl(hexToHsl(value))
            setOpen(current => !current)
          }}
        />
      </div>
      {open && (
        <div className="pdfs-color-picker" role="group" aria-label={t('inspector.customColor')}>
          <div className="pdfs-color-picker-head">
            <span className="pdfs-color-preview" style={{ background: value }} aria-hidden="true" />
            <code className="pdfs-color-hex">{value.toUpperCase()}</code>
            <button type="button" className="pdfs-icon-btn" onClick={() => { setOpen(false) }}
              aria-label={t('action.close')} title={t('action.close')}>
              <IconClose size={14} />
            </button>
          </div>
          <label className="pdfs-color-slider">
            <span>{t('inspector.hue')}</span>
            <input type="range" min={0} max={360} step={1} value={hsl[0]}
              onChange={event => { apply([Number(event.target.value), hsl[1], hsl[2]]) }} />
            <output>{hsl[0]}°</output>
          </label>
          <label className="pdfs-color-slider">
            <span>{t('inspector.saturation')}</span>
            <input type="range" min={0} max={100} step={1} value={hsl[1]}
              onChange={event => { apply([hsl[0], Number(event.target.value), hsl[2]]) }} />
            <output>{hsl[1]}%</output>
          </label>
          <label className="pdfs-color-slider">
            <span>{t('inspector.lightness')}</span>
            <input type="range" min={0} max={100} step={1} value={hsl[2]}
              onChange={event => { apply([hsl[0], hsl[1], Number(event.target.value)]) }} />
            <output>{hsl[2]}%</output>
          </label>
        </div>
      )}
    </Field>
  )
}

function RangeField({ label, value, min, max, step, display, onChange }: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <div className="pdfs-range-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={event => { onChange(Number(event.target.value)) }}
        />
        <span className="pdfs-range-value">{display}</span>
      </div>
    </Field>
  )
}

function AlignField({ t, value, onChange }: {
  t: PdfStudioTranslate
  value: TextStyle['align']
  onChange: (align: TextStyle['align']) => void
}) {
  const options: Array<{ value: TextStyle['align']; label: string; icon: ReactNode }> = [
    { value: 'left', label: t('inspector.alignLeft'), icon: <IconAlignLeft size={16} /> },
    { value: 'center', label: t('inspector.alignCenter'), icon: <IconAlignCenter size={16} /> },
    { value: 'right', label: t('inspector.alignRight'), icon: <IconAlignRight size={16} /> },
  ]
  return (
    <Field label={t('inspector.align')}>
      <div className="pdfs-segmented" role="group" aria-label={t('inspector.align')}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            className={`pdfs-segment${value === option.value ? ' is-active' : ''}`}
            aria-label={option.label}
            aria-pressed={value === option.value}
            title={option.label}
            onClick={() => { onChange(option.value) }}
          >
            {option.icon}
          </button>
        ))}
      </div>
    </Field>
  )
}

function TextControls({ t, value, onChange }: {
  t: PdfStudioTranslate
  value: TextStyle
  onChange: (patch: Partial<TextStyle>) => void
}) {
  return (
    <div className="pdfs-controls">
      <Field label={t('inspector.font')}>
        <select
          className="pdfs-select"
          value={value.fontFamily}
          aria-label={t('inspector.font')}
          onChange={event => { onChange({ fontFamily: event.target.value as FontFamily }) }}
        >
          {FONT_FAMILIES.map(family => (
            <option key={family} value={family}>{FONT_FAMILY_LABELS[family]}</option>
          ))}
        </select>
      </Field>
      <ColorField t={t} label={t('inspector.color')} value={value.color} presets={TEXT_PRESETS} onChange={color => { onChange({ color }) }} />
      <RangeField label={t('inspector.fontSize')} value={value.fontSize} min={Math.min(8, value.fontSize)}
        max={Math.max(72, value.fontSize)} step={0.1} display={`${value.fontSize} pt`}
        onChange={fontSize => { onChange({ fontSize }) }} />
      <div className="pdfs-field">
        <span className="pdfs-field-label">{t('inspector.text')}</span>
        <div className="pdfs-toggle-row">
          <button type="button" className={`pdfs-toggle pdfs-toggle-strong${value.bold ? ' is-active' : ''}`}
            aria-label={t('inspector.bold')} aria-pressed={value.bold} title={t('inspector.bold')}
            onClick={() => { onChange({ bold: !value.bold }) }}>B</button>
          <button type="button" className={`pdfs-toggle pdfs-toggle-italic${value.italic ? ' is-active' : ''}`}
            aria-label={t('inspector.italic')} aria-pressed={value.italic} title={t('inspector.italic')}
            onClick={() => { onChange({ italic: !value.italic }) }}>I</button>
          <button type="button" className={`pdfs-toggle${value.underline ? ' is-active' : ''}`}
            aria-label={t('inspector.underline')} aria-pressed={value.underline} title={t('inspector.underline')}
            onClick={() => { onChange({ underline: !value.underline }) }}>
            <IconUnderline size={15} />
          </button>
          <button type="button" className={`pdfs-toggle${value.strikethrough ? ' is-active' : ''}`}
            aria-label={t('inspector.strikethrough')} aria-pressed={value.strikethrough} title={t('inspector.strikethrough')}
            onClick={() => { onChange({ strikethrough: !value.strikethrough }) }}>
            <IconStrike size={15} />
          </button>
        </div>
      </div>
      <AlignField t={t} value={value.align} onChange={align => { onChange({ align }) }} />
      <p className="pdfs-hint">{t('inspector.fontWarning')}</p>
    </div>
  )
}

function HighlightControls({ t, value, onChange }: {
  t: PdfStudioTranslate
  value: HighlightStyle
  onChange: (patch: Partial<HighlightStyle>) => void
}) {
  return (
    <div className="pdfs-controls">
      <ColorField t={t} label={t('inspector.color')} value={value.color} presets={HIGHLIGHT_PRESETS} onChange={color => { onChange({ color }) }} />
      <RangeField label={t('inspector.opacity')} value={value.opacity} min={0.1} max={1} step={0.02}
        display={`${Math.round(value.opacity * 100)}%`} onChange={opacity => { onChange({ opacity }) }} />
    </div>
  )
}

function RectControls({ t, value, onChange }: {
  t: PdfStudioTranslate
  value: RectStyle
  onChange: (patch: Partial<RectStyle>) => void
}) {
  return (
    <div className="pdfs-controls">
      <ColorField t={t} label={t('inspector.stroke')} value={value.strokeColor} presets={COLOR_PRESETS} onChange={strokeColor => { onChange({ strokeColor }) }} />
      <RangeField label={t('inspector.strokeWidth')} value={value.strokeWidth} min={0} max={16} step={0.5}
        display={`${value.strokeWidth} pt`} onChange={strokeWidth => { onChange({ strokeWidth }) }} />
      <label className="pdfs-check">
        <input type="checkbox" checked={value.fillColor !== null} onChange={(event) => {
          onChange({ fillColor: event.target.checked ? '#111827' : null })
        }} />
        <span>{t('inspector.fill')}</span>
      </label>
      {value.fillColor !== null && (
        <ColorField t={t} label={t('inspector.fill')} value={value.fillColor} presets={COLOR_PRESETS}
          onChange={fillColor => { onChange({ fillColor }) }} />
      )}
      {value.fillColor !== null && <p className="pdfs-hint">{t('inspector.coverWarning')}</p>}
      <RangeField label={t('inspector.opacity')} value={value.opacity} min={0.1} max={1} step={0.02}
        display={`${Math.round(value.opacity * 100)}%`} onChange={opacity => { onChange({ opacity }) }} />
    </div>
  )
}

function InkControls({ t, value, onChange }: {
  t: PdfStudioTranslate
  value: InkStyle
  onChange: (patch: Partial<InkStyle>) => void
}) {
  return (
    <div className="pdfs-controls">
      <ColorField t={t} label={t('inspector.color')} value={value.color} presets={COLOR_PRESETS} onChange={color => { onChange({ color }) }} />
      <RangeField label={t('inspector.strokeWidth')} value={value.strokeWidth} min={0.5} max={16} step={0.5}
        display={`${value.strokeWidth} pt`} onChange={strokeWidth => { onChange({ strokeWidth }) }} />
      <RangeField label={t('inspector.opacity')} value={value.opacity} min={0.1} max={1} step={0.02}
        display={`${Math.round(value.opacity * 100)}%`} onChange={opacity => { onChange({ opacity }) }} />
    </div>
  )
}

function selectedTypeLabel(t: PdfStudioTranslate, annotation: Annotation): string {
  switch (annotation.type) {
    case 'text': return t('inspector.typeText')
    case 'highlight': return t('inspector.typeHighlight')
    case 'rect': return t('inspector.typeRect')
    case 'ink': return t('inspector.typeInk')
    case 'image': return t('inspector.typeImage')
    case 'strike': return t('inspector.typeStrike')
    case 'underline': return t('inspector.typeUnderline')
    case 'note': return t('inspector.typeNote')
    case 'redact': return t('inspector.typeRedact')
  }
}

export function Inspector({
  t,
  tool,
  selected,
  defaults,
  page,
  pageIndex,
  pageCount,
  annotationCount,
  redactionCount,
  editing,
  onClose,
  onChangeSelected,
  onChangeDefaults,
  onDeleteSelected,
  onEditText,
  onPickImage,
  onRotatePage,
  onMovePage,
  onDuplicatePage,
  onDeletePage,
  onAddBlankPage,
  onOpenDetails,
  onApplyRedactions,
}: InspectorProps) {
  const updateTextDefaults = (patch: Partial<TextStyle>): void => {
    onChangeDefaults({ ...defaults, text: { ...defaults.text, ...patch } })
  }
  const updateHighlightDefaults = (patch: Partial<HighlightStyle>): void => {
    onChangeDefaults({ ...defaults, highlight: { ...defaults.highlight, ...patch } })
  }
  const updateRectDefaults = (patch: Partial<RectStyle>): void => {
    onChangeDefaults({ ...defaults, rect: { ...defaults.rect, ...patch } })
  }
  const updateInkDefaults = (patch: Partial<InkStyle>): void => {
    onChangeDefaults({ ...defaults, ink: { ...defaults.ink, ...patch } })
  }
  const updateStrikeDefaults = (patch: Partial<InkStyle>): void => {
    onChangeDefaults({ ...defaults, strike: { ...defaults.strike, ...patch } })
  }
  const updateUnderlineDefaults = (patch: Partial<InkStyle>): void => {
    onChangeDefaults({ ...defaults, underline: { ...defaults.underline, ...patch } })
  }

  let heading = t('inspector.toolSettings')
  let controls: ReactNode
  if (selected === null) {
    if (tool === 'text') {
      controls = <TextControls t={t} value={defaults.text} onChange={updateTextDefaults} />
    } else if (tool === 'highlight') {
      controls = <HighlightControls t={t} value={defaults.highlight} onChange={updateHighlightDefaults} />
    } else if (tool === 'rect') {
      controls = <RectControls t={t} value={defaults.rect} onChange={updateRectDefaults} />
    } else if (tool === 'ink') {
      controls = <InkControls t={t} value={defaults.ink} onChange={updateInkDefaults} />
    } else if (tool === 'strike') {
      controls = <InkControls t={t} value={defaults.strike} onChange={updateStrikeDefaults} />
    } else if (tool === 'underline') {
      controls = <InkControls t={t} value={defaults.underline} onChange={updateUnderlineDefaults} />
    } else if (tool === 'note') {
      controls = (
        <>
          <ColorField t={t} label={t('inspector.color')} value={defaults.note.color} presets={HIGHLIGHT_PRESETS}
            onChange={color => { onChangeDefaults({ ...defaults, note: { ...defaults.note, color } }) }} />
          <RangeField label={t('inspector.opacity')} value={defaults.note.opacity} min={0.2} max={1} step={0.02}
            display={`${Math.round(defaults.note.opacity * 100)}%`}
            onChange={opacity => { onChangeDefaults({ ...defaults, note: { ...defaults.note, opacity } }) }} />
          <p className="pdfs-hint">{t('tool.noteHint')}</p>
        </>
      )
    } else if (tool === 'redact') {
      controls = (
        <>
          <ColorField t={t} label={t('inspector.fill')} value={defaults.redact.fillColor} presets={['#000000', '#1f2937', '#7f1d1d']}
            onChange={fillColor => { onChangeDefaults({ ...defaults, redact: { ...defaults.redact, fillColor } }) }} />
          <p className="pdfs-hint">{t('inspector.redactHint')}</p>
          {redactionCount > 0 && (
            <button type="button" className="pdfs-btn pdfs-btn-danger pdfs-btn-full" onClick={onApplyRedactions}>
              <IconRedact size={15} />{t('inspector.applyRedactions')} ({redactionCount})
            </button>
          )}
        </>
      )
    } else if (tool === 'image') {
      controls = (
        <>
          <p className="pdfs-hint">{t('inspector.imageHint')}</p>
          <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-full pdfs-btn-small" onClick={onPickImage}>
            {t('inspector.placeImage')}
          </button>
        </>
      )
    } else {
      controls = <p className="pdfs-hint">{t('inspector.noSelection')}</p>
    }
  } else {
    heading = t('inspector.selected', { type: selectedTypeLabel(t, selected) })
    const coalesce = (field: string): string => `style:${selected.id}:${field}`
    if (selected.type === 'text') {
      const text = selected as TextAnnotation
      controls = (
        <>
          <TextControls
            t={t}
            value={{
              fontSize: text.fontSize,
              color: text.color,
              bold: text.bold === true,
              italic: text.italic === true,
              fontFamily: text.fontFamily ?? 'sans',
              underline: text.underline === true,
              strikethrough: text.strikethrough === true,
              align: text.align ?? 'left',
            }}
            onChange={patch => { onChangeSelected({ ...text, ...patch }, coalesce(Object.keys(patch).join(','))) }}
          />
          {text.background !== undefined && (
            <>
              <ColorField t={t} label={t('inspector.background')} value={text.background} presets={TEXT_PRESETS}
                onChange={background => { onChangeSelected({ ...text, background }, coalesce('background')) }} />
              {text.sourceItemIndex !== undefined && <p className="pdfs-hint">{t('inspector.replaceTextHint')}</p>}
            </>
          )}
          {!editing && (
            <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-full" onClick={onEditText}>
              {t('inspector.editText')}
            </button>
          )}
        </>
      )
    } else if (selected.type === 'highlight') {
      const highlight = selected as HighlightAnnotation
      controls = (
        <HighlightControls
          t={t}
          value={{ color: highlight.color, opacity: highlight.opacity ?? 0.38 }}
          onChange={patch => { onChangeSelected({ ...highlight, ...patch }, coalesce(Object.keys(patch).join(','))) }}
        />
      )
    } else if (selected.type === 'rect') {
      const rect = selected as RectAnnotation
      controls = (
        <RectControls
          t={t}
          value={{ strokeColor: rect.strokeColor, fillColor: rect.fillColor ?? null, strokeWidth: rect.strokeWidth, opacity: rect.opacity ?? 1 }}
          onChange={patch => { onChangeSelected({ ...rect, ...patch }, coalesce(Object.keys(patch).join(','))) }}
        />
      )
    } else if (selected.type === 'ink') {
      const ink = selected as InkAnnotation
      controls = (
        <InkControls
          t={t}
          value={{ color: ink.color, strokeWidth: ink.strokeWidth, opacity: ink.opacity ?? 1 }}
          onChange={patch => { onChangeSelected({ ...ink, ...patch }, coalesce(Object.keys(patch).join(','))) }}
        />
      )
    } else if (selected.type === 'strike' || selected.type === 'underline') {
      const rule = selected as StrikeAnnotation | UnderlineAnnotation
      controls = (
        <InkControls
          t={t}
          value={{ color: rule.color, strokeWidth: rule.strokeWidth, opacity: rule.opacity ?? 1 }}
          onChange={patch => { onChangeSelected({ ...rule, ...patch }, coalesce(Object.keys(patch).join(','))) }}
        />
      )
    } else if (selected.type === 'note') {
      const note = selected as NoteAnnotation
      controls = (
        <>
          <Field label={t('inspector.noteText')}>
            <textarea
              className="pdfs-textarea"
              rows={4}
              value={note.text}
              placeholder={t('inspector.notePlaceholder')}
              aria-label={t('inspector.noteText')}
              onChange={event => { onChangeSelected({ ...note, text: event.target.value }, coalesce('text')) }}
            />
          </Field>
          <ColorField t={t} label={t('inspector.color')} value={note.color} presets={HIGHLIGHT_PRESETS}
            onChange={color => { onChangeSelected({ ...note, color }, coalesce('color')) }} />
          <RangeField label={t('inspector.opacity')} value={note.opacity ?? 1} min={0.2} max={1} step={0.02}
            display={`${Math.round((note.opacity ?? 1) * 100)}%`}
            onChange={opacity => { onChangeSelected({ ...note, opacity }, coalesce('opacity')) }} />
          <p className="pdfs-hint">{t('inspector.noteHint')}</p>
        </>
      )
    } else if (selected.type === 'redact') {
      const redact = selected as RedactAnnotation
      controls = (
        <>
          <ColorField t={t} label={t('inspector.fill')} value={redact.fillColor} presets={['#000000', '#1f2937', '#7f1d1d']}
            onChange={fillColor => { onChangeSelected({ ...redact, fillColor }, coalesce('fillColor')) }} />
          <p className="pdfs-hint">{t('inspector.redactHint')}</p>
          {redactionCount > 0 && (
            <button type="button" className="pdfs-btn pdfs-btn-danger pdfs-btn-full" onClick={onApplyRedactions}>
              <IconRedact size={15} />{t('inspector.applyRedactions')} ({redactionCount})
            </button>
          )}
        </>
      )
    } else {
      const image = selected as ImageAnnotation
      controls = (
        <>
          <RangeField label={t('inspector.opacity')} value={image.opacity ?? 1} min={0.1} max={1} step={0.02}
            display={`${Math.round((image.opacity ?? 1) * 100)}%`}
            onChange={opacity => { onChangeSelected({ ...image, opacity }, coalesce('opacity')) }} />
          <p className="pdfs-hint">{t('inspector.imageHint')}</p>
        </>
      )
    }
  }

  const display = page === null ? null : pageDisplaySize(page)

  return (
    <>
      <header className="pdfs-sidebar-head">
        <div className="pdfs-sidebar-title">
          <h2>{t('inspector.title')}</h2>
        </div>
        <button type="button" className="pdfs-icon-btn" onClick={onClose} aria-label={t('inspector.close')} title={t('inspector.close')}>
          <IconClose size={16} />
        </button>
      </header>
      <div className="pdfs-inspector-scroll">
        <section className="pdfs-panel-section" aria-label={heading}>
          <div className="pdfs-panel-heading">
            <h3>{heading}</h3>
          </div>
          {controls}
          {selected !== null && (
            <button type="button" className="pdfs-btn pdfs-btn-danger-soft pdfs-btn-full pdfs-inspector-delete" onClick={onDeleteSelected}>
              <IconTrash size={15} />{t('inspector.deleteAnnotation')}
            </button>
          )}
        </section>

        {page !== null && display !== null && (
          <section className="pdfs-panel-section" aria-label={t('inspector.pageSection')}>
            <div className="pdfs-panel-heading">
              <h3>{t('inspector.pageSection')}</h3>
              <span className="pdfs-panel-meta">{t('editor.pageOf', { current: pageIndex + 1, total: pageCount })}</span>
            </div>
            <p className="pdfs-page-size">{t('inspector.pageSize', { width: Math.round(display.width), height: Math.round(display.height) })}</p>
            <div className="pdfs-page-actions" role="group" aria-label={t('inspector.editorActions')}>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered" aria-label={t('inspector.rotateLeft')} title={t('inspector.rotateLeft')}
                onClick={() => { onRotatePage(-90) }}>
                <IconRotateCcw size={17} />
              </button>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered" aria-label={t('inspector.rotateRight')} title={t('inspector.rotateRight')}
                onClick={() => { onRotatePage(90) }}>
                <IconRotateCw size={17} />
              </button>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered" aria-label={t('inspector.moveUp')} title={t('inspector.moveUp')}
                disabled={pageIndex <= 0} onClick={() => { onMovePage(-1) }}>
                <IconArrowUp size={17} />
              </button>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered" aria-label={t('inspector.moveDown')} title={t('inspector.moveDown')}
                disabled={pageIndex >= pageCount - 1} onClick={() => { onMovePage(1) }}>
                <IconArrowDown size={17} />
              </button>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered" aria-label={t('inspector.duplicatePage')} title={t('inspector.duplicatePage')}
                onClick={onDuplicatePage}>
                <IconCopy size={17} />
              </button>
              <button type="button" className="pdfs-icon-btn pdfs-icon-btn-bordered pdfs-icon-btn-danger" aria-label={t('inspector.deletePage')} title={t('inspector.deletePage')}
                disabled={pageCount <= 1} onClick={onDeletePage}>
                <IconTrash size={17} />
              </button>
            </div>
            <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-full pdfs-btn-small" onClick={onAddBlankPage}>
              <IconPlus size={15} />{t('editor.addBlank')}
            </button>
          </section>
        )}

        <section className="pdfs-panel-section" aria-label={t('inspector.documentSection')}>
          <div className="pdfs-panel-heading">
            <h3>{t('inspector.documentSection')}</h3>
          </div>
          <p className="pdfs-hint">{t('inspector.documentStats', { pages: pageCount, annotations: annotationCount })}</p>
          <p className="pdfs-hint">{t('inspector.localHint')}</p>
          <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-full pdfs-btn-small" onClick={onOpenDetails}>
            <IconInfo size={15} />{t('inspector.openDetails')}
          </button>
        </section>
      </div>
    </>
  )
}
