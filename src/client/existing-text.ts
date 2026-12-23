/** Geometry and colour helpers for editing text that is already part of a PDF page. */
import type { PageViewport } from 'pdfjs-dist'
import type { FontFamily } from '../shared/types'

/** Structural subset of PDF.js text content used here; keeps this helper independent of internal type paths. */
export interface PdfTextContentLike {
  items: ReadonlyArray<unknown>
}

/** One horizontal PDF.js text item, positioned in displayed page points (scale 1). */
export interface ExistingTextRun {
  /** Raw index in PDF.js `getTextContent().items`; stable for an unchanged source page. */
  itemIndex: number
  text: string
  x: number
  /** Baseline y in display coordinates (origin top-left). */
  baseline: number
  width: number
  fontSize: number
  bold?: boolean
  italic?: boolean
  fontFamily?: FontFamily
}

export interface SampledTextColors {
  text: string
  background: string
}

type Affine = readonly [number, number, number, number, number, number]

/** Compose two PDF.js affine transforms (`outer` after `inner`). */
export function composeTransform(outer: readonly number[], inner: readonly number[]): Affine {
  return [
    outer[0]! * inner[0]! + outer[2]! * inner[1]!,
    outer[1]! * inner[0]! + outer[3]! * inner[1]!,
    outer[0]! * inner[2]! + outer[2]! * inner[3]!,
    outer[1]! * inner[2]! + outer[3]! * inner[3]!,
    outer[0]! * inner[4]! + outer[2]! * inner[5]! + outer[4]!,
    outer[1]! * inner[4]! + outer[3]! * inner[5]! + outer[5]!,
  ]
}

/**
 * Turn PDF.js text content into clickable runs. The page viewport must be at scale 1 so the
 * returned coordinates are the same display points used by PDF Studio annotations.
 */
export function collectExistingTextRuns(
  content: PdfTextContentLike,
  viewport: PageViewport,
  fontStyle?: (fontName: string) => { bold?: boolean; italic?: boolean; fontFamily?: FontFamily } | undefined,
): ExistingTextRun[] {
  const runs: ExistingTextRun[] = []
  content.items.forEach((value, itemIndex) => {
    if (typeof value !== 'object' || value === null) return
    const item = value as { str?: string; width?: number; transform?: readonly number[]; fontName?: string }
    if (item.str === undefined || item.str.trim() === '' || item.transform === undefined) return
    const transform = composeTransform(viewport.transform, item.transform)
    const angle = Math.atan2(transform[1], transform[0])
    // PDF Studio text annotations are upright; only edit horizontal runs.
    if (Math.abs(angle) > 0.02) return
    const fontSize = Math.hypot(transform[2], transform[3])
    const width = item.width ?? 0
    if (!Number.isFinite(fontSize) || fontSize < 4 || !Number.isFinite(width) || width < 1) return
    const x = transform[4]
    const baseline = transform[5]
    if (!Number.isFinite(x) || !Number.isFinite(baseline)) return
    if (x + width < 0 || x > viewport.width || baseline < -fontSize || baseline > viewport.height + fontSize) return
    const style = fontStyle?.(item.fontName ?? '')
    runs.push({
      itemIndex,
      text: item.str,
      x,
      baseline,
      width,
      fontSize,
      ...style?.bold === true ? { bold: true } : {},
      ...style?.italic === true ? { italic: true } : {},
      ...style?.fontFamily === undefined ? {} : { fontFamily: style.fontFamily },
    })
  })
  return runs
}

function hex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Choose the dominant opaque colour as the background and the farthest colour as the text.
 * The page canvas contains only the rendered page, so glyph pixels are a minority of a run box.
 */
export function detectTextColors(data: Uint8ClampedArray, width: number, height: number): SampledTextColors | null {
  if (width <= 0 || height <= 0) return null
  interface Bucket { r: number; g: number; b: number; count: number }
  const buckets = new Map<number, Bucket>()
  for (let index = 0; index + 3 < data.length; index += 4) {
    if (data[index + 3]! < 160) continue
    const r = data[index]!
    const g = data[index + 1]!
    const b = data[index + 2]!
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const bucket = buckets.get(key)
    if (bucket === undefined) buckets.set(key, { r, g, b, count: 1 })
    else {
      bucket.r += r
      bucket.g += g
      bucket.b += b
      bucket.count += 1
    }
  }
  let backgroundBucket: Bucket | null = null
  for (const bucket of buckets.values()) {
    if (backgroundBucket === null || bucket.count > backgroundBucket.count) backgroundBucket = bucket
  }
  if (backgroundBucket === null) return null
  const backgroundRgb: [number, number, number] = [
    backgroundBucket.r / backgroundBucket.count,
    backgroundBucket.g / backgroundBucket.count,
    backgroundBucket.b / backgroundBucket.count,
  ]
  let farthestDistance = -1
  let farthest: [number, number, number] | null = null
  for (let index = 0; index + 3 < data.length; index += 4) {
    if (data[index + 3]! < 160) continue
    const r = data[index]!
    const g = data[index + 1]!
    const b = data[index + 2]!
    const distance = (r - backgroundRgb[0]) ** 2 + (g - backgroundRgb[1]) ** 2 + (b - backgroundRgb[2]) ** 2
    if (distance > farthestDistance) {
      farthestDistance = distance
      farthest = [r, g, b]
    }
  }
  let textRgb = farthest
  if (farthestDistance < 900 || textRgb === null) {
    const luminance = (0.2126 * backgroundRgb[0] + 0.7152 * backgroundRgb[1] + 0.0722 * backgroundRgb[2]) / 255
    textRgb = luminance < 0.45 ? [255, 255, 255] : [17, 24, 39]
  }
  return { background: hex(backgroundRgb), text: hex(textRgb) }
}
