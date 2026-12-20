/** Browser half of PDF Studio: registers the sidebar entry, main panel, and locale dictionaries. */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { StudioGlyph } from './icons'
import { NS, dictionaries, type PdfStudioLocaleKey, type PdfStudioTranslate } from './locales'
import { PdfStudioPage } from './PdfStudioPage'
import { registerChatIntegration } from './chat-integration'

const PANEL_ID = 'pdf-studio' as MainPanelId

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** PDF Studio library, editor, and inspector copy. */
    pdfStudio: PdfStudioLocaleKey
  }
}

export const inject = ['slots', 'locale']

function PdfStudioNavIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <StudioGlyph size={size} />
}

function PdfStudioSlot({ t }: { t: PdfStudioTranslate }) {
  return <PdfStudioPage t={t} />
}

/** Register the global PDF Studio panel and its sidebar entry. */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, dictionaries), 'pdf-studio: dictionaries')
  const t = ctx.locale.bind(NS) as unknown as PdfStudioTranslate
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 30,
    locale: NS,
    label: () => t('panel.title'),
  }, PdfStudioNavIcon))
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, PdfStudioSlot))
  registerChatIntegration(ctx, t)
}
