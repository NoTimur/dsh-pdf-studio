/** AcroForm fields of the imported PDFs: fill, clear, and refresh values. */
import { useState } from 'react'
import { IconClose, IconForm, IconRefresh } from '../icons'
import { localizedError } from '../ui'
import type { FormField } from '../../shared/types'
import type { FormPanelProps } from './types'

export function FormPanel({ t, project, selectedPageId, onSelectPage, onChangeField, onRefresh, onClose }: FormPanelProps) {
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fields = project.form ?? []

  const refresh = async (): Promise<void> => {
    if (refreshing) return
    setRefreshing(true)
    setError(null)
    try {
      await onRefresh()
    } catch (caught) {
      setError(localizedError(t, caught))
    } finally {
      setRefreshing(false)
    }
  }

  const groups = project.pages.flatMap((page, index) => {
    const pageFields = fields.filter(field => field.pageId === page.id)
    return pageFields.length === 0 ? [] : [{ key: page.id, pageId: page.id, number: index + 1, fields: pageFields }]
  })
  const orphaned = fields.filter(field => field.pageId === null)

  const control = (field: FormField) => {
    const disabled = field.readOnly
    if (field.type === 'text') {
      if (field.multiline === true) {
        return (
          <textarea
            className="pdfs-textarea"
            rows={3}
            value={field.value ?? ''}
            placeholder={t('forms.placeholder')}
            maxLength={field.maxLength}
            disabled={disabled}
            aria-label={field.name}
            onChange={event => { onChangeField(field.name, event.target.value) }}
          />
        )
      }
      return (
        <input
          className="pdfs-text-input"
          type="text"
          value={field.value ?? ''}
          placeholder={t('forms.placeholder')}
          maxLength={field.maxLength}
          disabled={disabled}
          aria-label={field.name}
          onChange={event => { onChangeField(field.name, event.target.value) }}
        />
      )
    }
    if (field.type === 'checkbox') {
      return (
        <label className="pdfs-check">
          <input
            type="checkbox"
            checked={field.value === 'true'}
            disabled={disabled}
            onChange={event => { onChangeField(field.name, event.target.checked ? 'true' : 'false') }}
          />
          <span>{field.value === 'true' ? t('forms.checked') : t('forms.unchecked')}</span>
        </label>
      )
    }
    if (field.type === 'radio' || field.type === 'select') {
      return (
        <select
          className="pdfs-select"
          value={field.value ?? ''}
          disabled={disabled}
          aria-label={field.name}
          onChange={event => { onChangeField(field.name, event.target.value === '' ? null : event.target.value) }}
        >
          <option value="">{t('forms.choose')}</option>
          {field.options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      )
    }
    if (field.type === 'signature') {
      return <p className="pdfs-hint">{t('forms.signature')}</p>
    }
    return <p className="pdfs-hint">{field.value ?? ''}</p>
  }

  const row = (field: FormField) => (
    <div key={field.name} className="pdfs-form-item">
      <div className="pdfs-form-item-head">
        <span className="pdfs-form-label">{field.name}</span>
        {field.required && <span className="pdfs-badge">{t('forms.required')}</span>}
        {field.readOnly && <span className="pdfs-badge">{t('forms.readOnly')}</span>}
      </div>
      {control(field)}
    </div>
  )

  return (
    <>
      <header className="pdfs-sidebar-head">
        <div className="pdfs-sidebar-title">
          <IconForm size={17} />
          <h2>{t('forms.title')}</h2>
          {fields.length > 0 && <span className="pdfs-panel-meta">{t('forms.count', { count: fields.length })}</span>}
        </div>
        <button type="button" className="pdfs-icon-btn" onClick={onClose} aria-label={t('action.close')} title={t('action.close')}>
          <IconClose size={16} />
        </button>
      </header>
      <div className="pdfs-inspector-scroll">
        <section className="pdfs-panel-section" aria-label={t('forms.title')}>
          <p className="pdfs-hint">{t('forms.description')}</p>
          <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small pdfs-btn-full" onClick={() => { void refresh() }} disabled={refreshing}>
            {refreshing ? null : <IconRefresh size={15} />}{t('forms.refresh')}
          </button>
          {error !== null && <p className="pdfs-panel-error" role="alert">{error}</p>}
          {fields.length === 0 && <p className="pdfs-hint">{t('forms.none')}</p>}
        </section>

        {orphaned.length > 0 && (
          <section className="pdfs-panel-section" aria-label={t('forms.title')}>
            {orphaned.map(row)}
          </section>
        )}

        {groups.map(group => (
          <section key={group.key} className="pdfs-panel-section" aria-label={t('forms.page', { number: group.number })}>
            <button
              type="button"
              className={`pdfs-form-group-head${selectedPageId === group.pageId ? ' is-active' : ''}`}
              onClick={() => { onSelectPage(group.pageId) }}
              title={t('forms.page', { number: group.number })}
            >
              {t('forms.page', { number: group.number })}
            </button>
            {group.fields.map(row)}
          </section>
        ))}
      </div>
    </>
  )
}
