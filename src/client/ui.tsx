/** Small accessible UI helpers shared by the library and editor. */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { PdfStudioApiError } from './api'
import { IconClose } from './icons'
import type { PdfStudioLocaleKey, PdfStudioTranslate } from './locales'

export function Spinner({ size = 16, label }: { size?: number; label?: string }) {
  return (
    <span className="pdfs-spinner" style={{ width: size, height: size }} role={label === undefined ? undefined : 'status'}
      aria-label={label} aria-hidden={label === undefined ? true : undefined} />
  )
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

/** Translate an API/network failure, preferring the stable error code's localized copy. */
export function localizedError(t: PdfStudioTranslate, error: unknown): string {
  if (error instanceof PdfStudioApiError) {
    const key = `error.${error.code}` as PdfStudioLocaleKey
    const translated = t(key)
    if (translated !== key) return translated
    if (error.message.trim() !== '') return error.message
  }
  if (error instanceof Error && error.message.trim() !== '') return error.message
  return t('error.default')
}

export interface ToastState {
  id: number
  message: string
  tone: 'info' | 'error'
  actionLabel?: string
  onAction?: () => void
}

/** One auto-dismissing notice with a stable id for each call. */
export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null)
  const nextId = useRef(0)
  const showToast = useCallback((message: string, tone: 'info' | 'error' = 'info', action?: { label: string; run: () => void }) => {
    nextId.current += 1
    setToast({ id: nextId.current, message, tone, ...action === undefined ? {} : { actionLabel: action.label, onAction: action.run } })
  }, [])
  const dismissToast = useCallback(() => { setToast(null) }, [])
  useEffect(() => {
    if (toast === null) return
    const timer = window.setTimeout(() => { setToast(current => current?.id === toast.id ? null : current) }, toast.tone === 'error' ? 9000 : 4500)
    return () => { window.clearTimeout(timer) }
  }, [toast])
  return { toast, showToast, dismissToast }
}

export function ToastView({ toast, onDismiss, dismissLabel }: {
  toast: ToastState | null
  onDismiss: () => void
  dismissLabel: string
}) {
  if (toast === null) return null
  return (
    <div className={`pdfs-toast pdfs-toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
      <span className="pdfs-toast-message">{toast.message}</span>
      {toast.actionLabel !== undefined && toast.onAction !== undefined && (
        <button type="button" className="pdfs-toast-action" onClick={() => { toast.onAction?.(); onDismiss() }}>{toast.actionLabel}</button>
      )}
      <button type="button" className="pdfs-icon-btn pdfs-toast-close" aria-label={dismissLabel} title={dismissLabel} onClick={onDismiss}>
        <IconClose size={15} />
      </button>
    </div>
  )
}

interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'small' | 'medium'
  closeLabel: string
}

/** A native modal dialog: focus trapping, Escape, and backdrop behavior come from the browser. */
export function Dialog({ open, title, onClose, children, footer, size = 'medium', closeLabel }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog === null) return
    if (open && !dialog.open) {
      try { dialog.showModal() } catch { dialog.setAttribute('open', '') }
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])
  if (!open) return null
  return (
    <dialog
      ref={dialogRef}
      className={`pdfs-dialog pdfs-dialog-${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === dialogRef.current) onClose() }}
    >
      <div className="pdfs-dialog-card">
        <header className="pdfs-dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="pdfs-icon-btn" aria-label={closeLabel} title={closeLabel} onClick={onClose}>
            <IconClose size={17} />
          </button>
        </header>
        <div className="pdfs-dialog-body">{children}</div>
        {footer !== undefined && <footer className="pdfs-dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  )
}
