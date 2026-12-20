/** Root of the PDF Studio main panel: library and editor views plus their stylesheet. */
import { useState } from 'react'
import { PdfEditorPage } from './Editor'
import { PdfLibrary } from './Library'
import type { PdfStudioTranslate } from './locales'
import { STYLES } from './styles'
import type { Project } from '../shared/types'

interface StudioRoute {
  view: 'library' | 'editor'
  projectId?: string
  initialProject?: Project
}

export function PdfStudioPage({ t }: { t: PdfStudioTranslate }) {
  const [route, setRoute] = useState<StudioRoute>({ view: 'library' })
  return (
    <>
      <style>{STYLES}</style>
      {route.view === 'library' ? (
        <PdfLibrary
          t={t}
          onOpenProject={(project) => { setRoute({ view: 'editor', projectId: project.id, initialProject: project }) }}
        />
      ) : (
        <PdfEditorPage
          t={t}
          projectId={route.projectId!}
          initialProject={route.initialProject}
          onBack={() => { setRoute({ view: 'library' }) }}
          onDeleted={() => { setRoute({ view: 'library' }) }}
        />
      )}
    </>
  )
}
