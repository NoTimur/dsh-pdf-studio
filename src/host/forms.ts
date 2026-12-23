/**
 * AcroForm handling: discover fillable fields on import, and write/flatten their values on export.
 * Values are flattened so filled forms survive page copying and remain readable in any viewer.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import {
  PDFButton,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFSignature,
  PDFTextField,
  type PDFField,
  type PDFForm,
} from 'pdf-lib'
import { PdfStudioError, errorMessage } from '../shared/errors'
import { formRectToDisplay } from '../shared/model'
import type { FormField, FormFieldType, PageInfo } from '../shared/types'
import { PACKAGE_ROOT } from './pdf'

export function formFieldType(field: PDFField): FormFieldType {
  if (field instanceof PDFTextField) return 'text'
  if (field instanceof PDFCheckBox) return 'checkbox'
  if (field instanceof PDFRadioGroup) return 'radio'
  if (field instanceof PDFDropdown) return 'select'
  if (field instanceof PDFOptionList) return 'select'
  if (field instanceof PDFSignature) return 'signature'
  return 'unknown'
}

function selectedOption(field: PDFRadioGroup | PDFDropdown | PDFOptionList): string | null {
  if (field instanceof PDFRadioGroup) return field.getSelected() ?? null
  const selected = field.getSelected()
  return selected.length > 0 ? selected[0] ?? null : null
}

/** Read the fillable fields of one PDF source and map them onto the project pages that show it. */
export async function extractFormFields(bytes: Uint8Array, sourceId: string, pages: readonly PageInfo[]): Promise<FormField[]> {
  let document: PDFDocument
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (error) {
    throw new PdfStudioError('INVALID_PDF', `A stored source PDF could not be opened: ${errorMessage(error)}`)
  }
  let form: PDFForm
  try {
    form = document.getForm()
  } catch {
    return []
  }
  let fields: PDFField[]
  try {
    fields = form.getFields()
  } catch {
    return []
  }
  const pageRefs = document.getPages().map((page, index) => ({ ref: page.ref.toString(), index }))
  const out: FormField[] = []
  for (const field of fields) {
    if (field instanceof PDFButton) continue
    const name = field.getName()
    if (name === undefined || name === '') continue
    const type = formFieldType(field)
    let options: string[] = []
    let value: string | null = null
    let multiline: boolean | undefined
    let maxLength: number | undefined
    try {
      if (field instanceof PDFTextField) {
        const text = field.getText()
        value = text !== undefined && text !== '' ? text : null
        multiline = field.isMultiline() ? true : undefined
        const max = field.getMaxLength()
        maxLength = max === undefined ? undefined : max
      } else if (field instanceof PDFCheckBox) {
        value = field.isChecked() ? 'true' : null
      } else if (field instanceof PDFRadioGroup || field instanceof PDFDropdown || field instanceof PDFOptionList) {
        options = field.getOptions()
        value = selectedOption(field)
      }
    } catch {
      // A malformed field is still listed, but without initial value or options.
    }
    const widgets = field.acroField.getWidgets()
    let pageIndex: number | undefined
    for (const widget of widgets) {
      let pageRef: string | undefined
      try {
        pageRef = widget.P?.()?.toString()
      } catch {
        pageRef = undefined
      }
      if (pageRef !== undefined) {
        pageIndex = pageRefs.find(entry => entry.ref === pageRef)?.index
        if (pageIndex !== undefined) break
      }
    }
    const targetPage = pageIndex === undefined
      ? undefined
      : pages.find(page => page.sourceId === sourceId && page.sourcePageIndex === pageIndex)
    let rect: FormField['rect'] = null
    if (targetPage !== undefined && widgets.length > 0) {
      try {
        const raw = widgets[0]!.getRectangle()
        if (Number.isFinite(raw.x) && Number.isFinite(raw.y) && Number.isFinite(raw.width) && Number.isFinite(raw.height)) {
          rect = formRectToDisplay(raw, targetPage)
        }
      } catch {
        rect = null
      }
    }
    out.push({
      name,
      type,
      sourceId,
      pageId: targetPage?.id ?? null,
      rect,
      options,
      value,
      readOnly: field.isReadOnly() === true,
      required: field.isRequired() === true,
      ...multiline === true ? { multiline } : {},
      ...maxLength === undefined ? {} : { maxLength },
    })
  }
  return out
}

let formFontBytes: Promise<Uint8Array> | undefined

function loadFormFont(): Promise<Uint8Array> {
  formFontBytes ??= readFile(join(PACKAGE_ROOT, 'assets', 'fonts', 'NotoSans-Regular.ttf'))
  return formFontBytes
}

/**
 * Apply values to one source PDF, rebuild field appearances with Noto Sans, and flatten the form.
 * Returns the original bytes when nothing needs to change.
 */
export async function fillAndFlattenSource(bytes: Uint8Array, values: ReadonlyMap<string, string>): Promise<Uint8Array> {
  if (values.size === 0) return bytes
  let document: PDFDocument
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (error) {
    throw new PdfStudioError('INVALID_PDF', `A stored source PDF could not be opened: ${errorMessage(error)}`)
  }
  document.registerFontkit(fontkit)
  let form: PDFForm
  try {
    form = document.getForm()
  } catch {
    return bytes
  }
  let changed = false
  for (const [name, value] of values) {
    let field: PDFField
    try {
      field = form.getField(name)
    } catch {
      continue
    }
    try {
      if (field.isReadOnly()) continue
      if (field instanceof PDFTextField) {
        const max = field.getMaxLength()
        field.setText(max === undefined ? value : value.slice(0, max))
        changed = true
      } else if (field instanceof PDFCheckBox) {
        if (value === 'true') field.check()
        else field.uncheck()
        changed = true
      } else if (field instanceof PDFRadioGroup) {
        if (value === '') field.clear()
        else field.select(value)
        changed = true
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        if (value === '') field.clear()
        else field.select(value)
        changed = true
      }
    } catch {
      // Keep filling the remaining fields when one field rejects its value.
    }
  }
  if (!changed) return bytes
  try {
    const font = await document.embedFont(await loadFormFont(), { subset: true })
    form.updateFieldAppearances(font)
    form.flatten()
    return await document.save()
  } catch (error) {
    throw new PdfStudioError('EXPORT_FAILED', `The form values could not be applied: ${errorMessage(error)}`)
  }
}
