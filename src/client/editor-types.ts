/** Editor-local types shared by the page workspace and annotation layer. */

export type Tool = 'select' | 'text' | 'edit-text' | 'highlight' | 'rect' | 'ink' | 'image'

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

export interface ToolDefaults {
  text: TextStyle
  highlight: HighlightStyle
  rect: RectStyle
  ink: InkStyle
  image: { opacity: number }
}

export const DEFAULT_TOOL_DEFAULTS: ToolDefaults = {
  text: { fontSize: 16, color: '#111827', bold: false, italic: false, align: 'left' },
  highlight: { color: '#ffe066', opacity: 0.42 },
  rect: { strokeColor: '#e5484d', fillColor: null, strokeWidth: 2, opacity: 1 },
  ink: { color: '#111827', strokeWidth: 2, opacity: 1 },
  image: { opacity: 1 },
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
