/** Editor-local types shared by the page workspace and annotation layer. */
import type { FontFamily } from '../shared/types'

export type Tool = 'select' | 'text' | 'edit-text' | 'highlight' | 'rect' | 'ink' | 'image' | 'strike' | 'underline' | 'note' | 'redact'

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface TextStyle {
  fontSize: number
  color: string
  bold: boolean
  italic: boolean
  fontFamily: FontFamily
  underline: boolean
  strikethrough: boolean
  align: 'left' | 'center' | 'right'
}

export interface HighlightStyle {
  color: string
  opacity: number
}

export interface RectStyle {
  strokeColor: string
  fillColor: string | null
  strokeWidth: number
  opacity: number
}

export interface InkStyle {
  color: string
  strokeWidth: number
  opacity: number
}

export interface RuleStyle {
  color: string
  strokeWidth: number
  opacity: number
}

export interface NoteStyle {
  color: string
  opacity: number
}

export interface RedactStyle {
  fillColor: string
  opacity: number
}

export interface ToolDefaults {
  text: TextStyle
  highlight: HighlightStyle
  rect: RectStyle
  ink: InkStyle
  image: { opacity: number }
  strike: RuleStyle
  underline: RuleStyle
  note: NoteStyle
  redact: RedactStyle
}

export const DEFAULT_TOOL_DEFAULTS: ToolDefaults = {
  text: { fontSize: 16, color: '#111827', bold: false, italic: false, fontFamily: 'sans', underline: false, strikethrough: false, align: 'left' },
  highlight: { color: '#ffe066', opacity: 0.42 },
  rect: { strokeColor: '#e5484d', fillColor: null, strokeWidth: 2, opacity: 1 },
  ink: { color: '#111827', strokeWidth: 2, opacity: 1 },
  image: { opacity: 1 },
  strike: { color: '#e5484d', strokeWidth: 1.6, opacity: 1 },
  underline: { color: '#2563eb', strokeWidth: 1.6, opacity: 1 },
  note: { color: '#ffe066', opacity: 1 },
  redact: { fillColor: '#000000', opacity: 1 },
}

export const COLOR_PRESETS = [
  '#111827',
  '#e5484d',
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#ffffff',
  '#000000',
] as const

export const HIGHLIGHT_PRESETS = [
  '#ffe066',
  '#a7f3d0',
  '#bfdbfe',
  '#fbcfe8',
  '#fed7aa',
  '#e9d5ff',
] as const

export const TEXT_PRESETS = [
  '#111827',
  '#e5484d',
  '#2563eb',
  '#059669',
  '#d97706',
  '#ffffff',
] as const

export const FONT_FAMILY_LABELS: Record<FontFamily, string> = {
  sans: 'Noto Sans',
  serif: 'Noto Serif',
  classic: 'Liberation Serif',
  mono: 'Liberation Mono',
  condensed: 'Liberation Sans Narrow',
}

export const FONT_FAMILY_CSS: Record<FontFamily, string> = {
  sans: '"PDF Studio Sans", "Noto Sans", sans-serif',
  serif: '"PDF Studio Serif", "Noto Serif", serif',
  classic: '"PDF Studio Classic", "Liberation Serif", serif',
  mono: '"PDF Studio Mono", "Liberation Mono", monospace',
  condensed: '"PDF Studio Condensed", "Liberation Sans Narrow", sans-serif',
}
