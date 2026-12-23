/** Hand-drawn UI glyphs for PDF Studio. They use currentColor and carry no external assets. */
import type { SVGProps } from 'react'

export interface IconProps {
  size?: number
  className?: string
}

function Svg({ size = 18, className, children, ...rest }: IconProps & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className} {...rest}>
      {children}
    </svg>
  )
}

export function StudioGlyph({ size = 18, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M7 3.5h7.2L19 8.3V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5z" />
      <path d="M14 3.5V8.4h4.8" />
      <path d="M10.4 12.1l1.15 2.5 2.5 1.15-2.5 1.15-1.15 2.5-1.15-2.5-2.5-1.15 2.5-1.15z" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function IconBack({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M14.5 6l-6 6 6 6" /></Svg>
}

export function IconChevronLeft({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M14.5 6l-6 6 6 6" /></Svg>
}

export function IconChevronRight({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M9.5 6l6 6-6 6" /></Svg>
}

export function IconPlus({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 5v14M5 12h14" /></Svg>
}

export function IconUpload({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 16V4M8 8l4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></Svg>
}

export function IconDownload({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 4v12M8 12l4 4 4-4M5 19h14" /></Svg>
}

export function IconUndo({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M8 7L4 11l4 4" /><path d="M4 11h9a6 6 0 0 1 0 12h-1" /></Svg>
}

export function IconRedo({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M16 7l4 4-4 4" /><path d="M20 11h-9a6 6 0 0 0 0 12h1" /></Svg>
}

export function IconTrash({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v5M14 11v5" /></Svg>
}

export function IconCopy({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="8" y="8" width="11" height="12" rx="2" /><path d="M5 16V6a2 2 0 0 1 2-2h9" /></Svg>
}

export function IconRotateCw({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M20 11a8 8 0 1 0-2.3 6.7" /><path d="M20 4v7h-7" /></Svg>
}

export function IconRotateCcw({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 11a8 8 0 1 1 2.3 6.7" /><path d="M4 4v7h7" /></Svg>
}

export function IconArrowUp({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 19V5M6 11l6-6 6 6" /></Svg>
}

export function IconArrowDown({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 5v14M6 13l6 6 6-6" /></Svg>
}

export function IconClose({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M6 6l12 12M18 6L6 18" /></Svg>
}

export function IconSearch({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></Svg>
}

export function IconRefresh({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 8.3A7 7 0 0 1 19.8 12M4.2 12a7 7 0 0 0 13.7 3.7" /></Svg>
}

export function IconInfo({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.7v.2" /></Svg>
}

export function IconPages({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M9 4v16" /></Svg>
}

export function IconInspector({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M15 4v16" /></Svg>
}

export function IconCheck({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M5 12.5l4.5 4.5L19 6.8" /></Svg>
}

export function IconAlert({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M12 4l9 16H3z" /><path d="M12 9.5v4.2M12 17v.2" /></Svg>
}

export function IconFile({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M7 3.5h7.2L19 8.3V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5z" /><path d="M14 3.5V8.4h4.8M9 12h6M9 15.5h6" /></Svg>
}

export function IconCursor({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M5.5 3.5l13 7.2-5.5 1.4-2.2 5.4z" fill="currentColor" stroke="none" /></Svg>
}

export function IconText({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M5 5.5h14M12 5.5V19M9 19h6" /></Svg>
}

export function IconTextEdit({ size = 18, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M4.5 5.5h10M9.5 5.5v13M7.5 18.5h4" />
      <path d="M14.2 14.2l4.1-4.1 1.7 1.7-4.1 4.1-2.2.6z" />
    </Svg>
  )
}

export function IconHighlight({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M5 19h14M8 15.5l8.6-9.2 2.2 2.1L10.2 17.6 7 18z" /><path d="M8 15.5l2.2 2.1" /></Svg>
}

export function IconRect({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4.5" y="6" width="15" height="12" rx="1.8" /></Svg>
}

export function IconInk({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 19.5c3.6-7.4 6.2-2.2 8.6-6.6 2-3.6 4.1-3.9 7.4-7.5" /><path d="M4 19.5l1.2-3.7 2.6 2.6z" fill="currentColor" stroke="none" /></Svg>
}

export function IconImage({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="3.5" y="5" width="17" height="14" rx="2.2" /><circle cx="9" cy="10" r="1.5" /><path d="M4.5 17l4.6-4.4 3.3 3 2.2-2 4.9 4" /></Svg>
}

export function IconStrike({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M7 6.5h10M8.5 17.5h7" /><path d="M5 12h14" /><path d="M9 6.5c0-2 1.4-3 3-3s3 1 3 2.6M15 17.5c0 2-1.4 3-3 3s-3-1-3-2.6" /></Svg>
}

export function IconUnderline({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M7 4.5v6.8a5 5 0 0 0 10 0V4.5" /><path d="M5 20h14" /></Svg>
}

export function IconNote({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M5 4.5h9.5L19 9v10.5H5z" /><path d="M14.5 4.5V9H19" /><path d="M8.5 13h7M8.5 16h4.5" /></Svg>
}

export function IconRedact({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4" y="6" width="16" height="12" rx="1.5" /><path d="M7 10h10M7 14h10" /><path d="M4 4l16 16" strokeWidth="1.4" /></Svg>
}

export function IconOcr({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" /><path d="M8.5 9.5h7M12 9.5v6" /></Svg>
}

export function IconForm({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8.5h8M8 12.5h8M8 16.5h4.5" /></Svg>
}

export function IconAlignLeft({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 7h16M4 12h10M4 17h13" /></Svg>
}

export function IconAlignCenter({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 7h16M7 12h10M5.5 17h13" /></Svg>
}

export function IconAlignRight({ size = 18, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M4 7h16M10 12h10M7 17h13" /></Svg>
}

export function EmptyDeskIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 280 190" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pdfs-empty-page" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--dsw-alias-bg-layer-1)" />
          <stop offset="1" stopColor="var(--dsw-alias-bg-layer-2)" />
        </linearGradient>
      </defs>
      <ellipse cx="140" cy="169" rx="92" ry="12" fill="var(--dsw-alias-bg-layer-2)" />
      <g transform="rotate(-8 112 92)">
        <rect x="68" y="34" width="96" height="122" rx="9" fill="url(#pdfs-empty-page)" stroke="var(--dsw-alias-border-l2)" strokeWidth="1.5" />
      </g>
      <g transform="rotate(5 166 94)">
        <rect x="118" y="28" width="96" height="126" rx="9" fill="url(#pdfs-empty-page)" stroke="var(--dsw-alias-border-l1)" strokeWidth="1.5" />
        <path d="M168 28v26h26" fill="var(--dsw-alias-bg-layer-2)" stroke="var(--dsw-alias-border-l1)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M140 79h52M140 92h40M140 105h46M140 118h30" stroke="var(--dsw-alias-border-l2)" strokeWidth="4" strokeLinecap="round" />
      </g>
      <circle cx="197" cy="146" r="22" fill="var(--dsw-alias-brand-primary)" />
      <path d="M187 146h20M197 136v20" stroke="var(--dsw-alias-bg-base)" strokeWidth="3.4" strokeLinecap="round" />
      <g opacity="0.9">
        <path d="M50 58l3.2 7 7 3.2-7 3.2-3.2 7-3.2-7-7-3.2 7-3.2z" fill="var(--dsw-alias-brand-primary)" />
        <circle cx="238" cy="56" r="4" fill="var(--dsw-alias-border-l2)" />
        <circle cx="54" cy="128" r="2.5" fill="var(--dsw-alias-border-l2)" />
      </g>
    </svg>
  )
}
