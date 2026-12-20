/** PDF Studio Host half: project storage, the authenticated browser API, and agent tools. */
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { ASSET_PREFIX, createPdfStudioAssetHandler } from './assets'
import { API_PREFIX, createPdfStudioApi } from './server'
import { PdfStudioService } from './service'
import { registerPdfStudioTools } from './tools'

export const name = 'pdf-studio'

export interface Config {
  /** Project library directory. Defaults to `$DSH_HOME/pdf-studio`. */
  root?: string
}

function expandHome(value: string): string {
  return value.replace(/^~(?=$|[\\/])/, homedir())
}

function libraryRoot(config: Config | undefined): string {
  const configured = config?.root ?? process.env.DSH_PDF_STUDIO_HOME
  if (configured !== undefined && configured.trim() !== '') return resolve(expandHome(configured.trim()))
  return join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'pdf-studio')
}

/** Activate PDF Studio. Tools and the browser API activate independently when their services exist. */
export function apply(ctx: Context, config?: Config): void {
  const service = new PdfStudioService({ root: libraryRoot(config) })
  ctx.inject(['tools'], (toolCtx) => {
    registerPdfStudioTools(toolCtx, service)
  })
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () => {
        const api = webCtx.webServer.register({
          kind: 'prefix',
          path: API_PREFIX,
          auth: 'required',
          handler: createPdfStudioApi(service, webCtx.logger),
        })
        const assets = webCtx.webServer.register({
          kind: 'prefix',
          path: ASSET_PREFIX,
          auth: 'anonymous',
          handler: createPdfStudioAssetHandler(),
        })
        return () => {
          assets()
          api()
        }
      },
      'pdf-studio: browser API and static assets',
    )
  })
}
