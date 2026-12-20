import test from 'node:test'
import assert from 'node:assert/strict'
import { dictionaries, en } from '../src/client/locales'

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{[a-zA-Z]+\}/g)].map(match => match[0]).sort()
}

test('every locale dictionary covers the English keys and placeholders', () => {
  const englishKeys = Object.keys(en).sort()
  for (const [language, dictionary] of Object.entries(dictionaries)) {
    assert.deepEqual(Object.keys(dictionary).sort(), englishKeys, `${language} keys should match English`)
    for (const key of englishKeys) {
      const value = dictionary[key as keyof typeof dictionary]
      assert.ok(typeof value === 'string' && value.trim() !== '', `${language}.${key} must not be empty`)
      assert.deepEqual(placeholders(value), placeholders(en[key as keyof typeof en]), `${language}.${key} placeholders`)
    }
  }
  assert.equal(dictionaries.zh['panel.title'], 'PDF Studio')
  assert.notEqual(dictionaries.zh['tool.editText'], en['tool.editText'])
})
