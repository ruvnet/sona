import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { organs, organRefs } from '../../dist/learn/organs.js'

const load = file => JSON.parse(readFileSync(new URL('../../dist/models/' + file + '.json', import.meta.url), 'utf8'))
const parts = load('index')
const groups = load('groups')

for (const [kind, rows] of [['part', parts], ['composite', groups]]) {
  test('Every organ ' + kind + ' has a function card', () => {
    const layer = rows.filter(row => row.layer === 'organs')
    assert.ok(layer.length)
    for (const {name} of layer) assert.ok(Object.hasOwn(organs, name), name)
  })
}

test('Every function card has a selectable target and a cited explanation', () => {
  const names = new Set([...parts, ...groups].map(row => row.name))
  for (const [name, card] of Object.entries(organs)) {
    assert.ok(names.has(name), name)
    assert.match(card.role, /^[^.]+\.$/, name)
    assert.match(card.detail, /\w+.*\.$/, name)
    assert.ok(card.family.trim(), name)
    assert.ok(Object.hasOwn(organRefs, card.ref), name)
  }
})

test('Reference labels and URLs are present for all used sources', () => {
  const used = new Set(Object.values(organs).map(card => card.ref))
  for (const [id, {label, url}] of Object.entries(organRefs)) {
    assert.ok(used.has(id), id)
    assert.ok(label.trim(), id)
    assert.equal(new URL(url).protocol, 'https:', id)
  }
})
