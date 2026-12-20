/** Chat-adjacent access to PDF Studio: a right-sidebar editor tab and a composer shortcut. */
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { StudioGlyph } from './icons'
import { NS, type PdfStudioTranslate } from './locales'
import { PdfStudioPage } from './PdfStudioPage'

/** The tab body's key in `sidebar.right.pane.tab`. */
export const PDF_STUDIO_TAB_ID = 'dsh-pdf-studio'

/** The page kind opened by the composer shortcut and the right-sidebar guide. */
export const PDF_STUDIO_TAB_KIND = 'pdf-studio'

const CHAT_STYLES = `
.pdfs-chat-open {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 170px;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}
.pdfs-chat-open-icon { flex: none; }
.pdfs-chat-open-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (hover: hover) {
  .pdfs-chat-open:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
    color: var(--dsw-alias-label-primary);
  }
}
.pdfs-chat-open:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
@container (max-width: 620px) {
  .pdfs-chat-open-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
}
`

function rightbarDefinition(t: PdfStudioTranslate): SidebarRightTabDefinition {
  return {
    id: PDF_STUDIO_TAB_ID,
    kind: PDF_STUDIO_TAB_KIND,
    keepMounted: true,
    title: () => t('panel.title'),
    guide: [{
      id: 'editor',
      order: 30,
      title: () => t('chat.guideTitle'),
      description: () => t('chat.guideDescription'),
      icon: StudioGlyph,
    }],
  }
}

function PdfStudioRightbarBody({ t }: { t: PdfStudioTranslate }) {
  return (
    <div className="pdfs-rightbar-embed">
      <PdfStudioPage t={t} />
    </div>
  )
}

/**
 * Register the chat-side editor tab and the composer shortcut. The optional injection keeps the
 * main panel and tools working in profiles that do not compose the right Sidebar.
 */
export function registerChatIntegration(ctx: ClientContext, t: PdfStudioTranslate): void {
  ctx.inject(['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'], (scope) => {
    scope.effect(
      () => scope.sidebarRightTabs.register(rightbarDefinition(t)),
      'pdf-studio: right-sidebar tab type',
    )
    scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
      name: 'sidebar.right.pane.tab',
      key: PDF_STUDIO_TAB_ID,
      locale: NS,
    }, PdfStudioRightbarBody))

    function ChatPdfStudioButton({ t: translate }: { t: PdfStudioTranslate }) {
      return (
        <>
          <style>{CHAT_STYLES}</style>
          <button
            type="button"
            className="pdfs-chat-open"
            aria-label={translate('chat.open')}
            title={translate('chat.openTitle')}
            onClick={() => { scope.sidebarRight.openTab(PDF_STUDIO_TAB_KIND) }}
          >
            <span className="pdfs-chat-open-icon"><StudioGlyph size={16} /></span>
            <span className="pdfs-chat-open-label">{translate('chat.open')}</span>
          </button>
        </>
      )
    }

    scope.slots.inject('conversation.input.left', () => scope.slots.register({
      name: 'conversation.input.left',
      id: 'pdf-studio',
      order: 20,
      locale: NS,
      label: () => t('panel.title'),
    }, ChatPdfStudioButton))
  })
}
