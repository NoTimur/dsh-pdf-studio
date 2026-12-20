/** Project details dialog: name, PDF metadata, source files, and the delete entry point. */
import { useState } from 'react'
import { IconFile, IconImage, IconTrash } from './icons'
import type { PdfStudioTranslate } from './locales'
import { Dialog, formatBytes } from './ui'
import type { Project, ProjectMeta } from '../shared/types'

interface DetailsDialogProps {
  t: PdfStudioTranslate
  project: Project
  onClose: () => void
  onSave: (name: string, meta: ProjectMeta) => void
  onDelete: () => void
}

export function DetailsDialog({ t, project, onClose, onSave, onDelete }: DetailsDialogProps) {
  const [name, setName] = useState(project.name)
  const [title, setTitle] = useState(project.meta.title ?? '')
  const [author, setAuthor] = useState(project.meta.author ?? '')
  const [subject, setSubject] = useState(project.meta.subject ?? '')
  const [keywords, setKeywords] = useState(project.meta.keywords ?? '')
  const [nameError, setNameError] = useState(false)

  const submit = (): void => {
    const nextName = name.trim()
    if (nextName === '') {
      setNameError(true)
      return
    }
    const meta: ProjectMeta = {
      title: title.trim(),
      author: author.trim(),
      subject: subject.trim(),
      keywords: keywords.trim(),
    }
    onSave(nextName, meta)
  }

  return (
    <Dialog
      open
      title={t('details.title')}
      onClose={onClose}
      closeLabel={t('action.close')}
      footer={(
        <>
          <button type="button" className="pdfs-btn pdfs-btn-danger-soft pdfs-dialog-delete" onClick={onDelete}>
            <IconTrash size={15} />{t('details.delete')}
          </button>
          <span className="pdfs-dialog-spacer" />
          <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={onClose}>{t('action.cancel')}</button>
          <button type="button" className="pdfs-btn pdfs-btn-primary" onClick={submit}>{t('action.save')}</button>
        </>
      )}
    >
      <div className="pdfs-form">
        <label className="pdfs-form-field">
          <span>{t('details.name')}</span>
          <input
            type="text"
            value={name}
            maxLength={160}
            autoFocus
            aria-invalid={nameError}
            onChange={(event) => { setName(event.target.value); if (nameError) setNameError(false) }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit() } }}
          />
          {nameError && <span className="pdfs-form-error" role="alert">{t('details.nameRequired')}</span>}
        </label>
        <label className="pdfs-form-field">
          <span>{t('details.docTitle')}</span>
          <input type="text" value={title} maxLength={300} onChange={event => { setTitle(event.target.value) }} />
        </label>
        <div className="pdfs-form-row">
          <label className="pdfs-form-field">
            <span>{t('details.author')}</span>
            <input type="text" value={author} maxLength={200} onChange={event => { setAuthor(event.target.value) }} />
          </label>
          <label className="pdfs-form-field">
            <span>{t('details.subject')}</span>
            <input type="text" value={subject} maxLength={600} onChange={event => { setSubject(event.target.value) }} />
          </label>
        </div>
        <label className="pdfs-form-field">
          <span>{t('details.keywords')}</span>
          <input type="text" value={keywords} maxLength={600} placeholder={t('details.keywordsHint')} onChange={event => { setKeywords(event.target.value) }} />
        </label>
      </div>

      <section className="pdfs-details-sources" aria-label={t('details.sources')}>
        <h3>{t('details.sources')}</h3>
        {project.sources.length === 0 ? (
          <p className="pdfs-hint">{t('details.noSources')}</p>
        ) : (
          <ul>
            {project.sources.map(source => (
              <li key={source.id}>
                <span className="pdfs-source-icon">{source.kind === 'pdf' ? <IconFile size={16} /> : <IconImage size={16} />}</span>
                <span className="pdfs-source-name" title={source.name}>{source.name}</span>
                <span className="pdfs-source-kind">
                  {source.kind === 'pdf' ? t('details.sourcePdf') : t('details.sourceImage')}
                  {source.kind === 'pdf' && source.pageCount !== undefined ? ` · ${source.pageCount}` : ''}
                </span>
                <span className="pdfs-source-size">{formatBytes(source.size)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Dialog>
  )
}
