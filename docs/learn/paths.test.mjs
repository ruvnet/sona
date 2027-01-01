import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { paths, pathRefs } from '../../dist/learn/paths.js'

const data = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const parts = ['index', 'groups'].flatMap(file => JSON.parse(data('../../dist/models/' + file + '.json')))
const targets = id => paths.find(path => path.id === id).steps.map(([name]) => name)

test('every path has an individual key, a readable mobile title and a documented source', () => {
  const evidence = data('paths.md')
  assert.equal(paths.length, new Set(paths.map(p => p.id)).size)
  for (const path of paths) {
    assert.match(path.id, /^[a-z][a-z0-9]*$/)
    assert.ok(['brain', 'body'].includes(path.kind))
    assert.ok(path.title.trim() && path.title.length < 26, path.title)
    assert.ok(path.summary.trim() && path.summary.length < 165)
    const ref = pathRefs[path.ref]
    assert.ok(ref?.label?.trim(), path.id)
    assert.equal(new URL(ref.url).protocol, 'https:')
    const row = evidence.split('\n').find(line => line.startsWith('| ' + path.title + ' |'))
    assert.ok(row?.includes('(' + ref.url + ')'), path.title)
  }
})

test('each tour selects a single known mesh or composite for every step', () => {
  for (const path of paths) {
    assert.ok(path.steps.length >= 4 && path.steps.length <= 7, path.id)
    for (const step of path.steps) {
      assert.equal(step.length, 3)
      const [name, title, body] = step
      assert.equal(parts.filter(p => p.name === name).length, 1, path.id + ' at ' + name)
      assert.ok(title.trim() && title.length < 26, title)
      assert.ok(body.trim() && body.length < 165, body)
    }
  }
})

test('the nasal retina example and thumb movement cross to the opposite side', () => {
  assert.deepEqual(targets('vision'), ['Left retina', 'Left optic nerve', 'Optic chiasm', 'Right optic tract', 'Right lateral geniculate body', 'Right occipital lobe'])
  assert.match(paths.find(p => p.id === 'vision').steps[2][2], /nasal/)
  assert.equal(targets('movement')[0], 'Left precentral gyrus')
  assert.deepEqual(targets('movement').slice(-2), ['Medulla oblongata', 'Right opponens pollicis'])
})

test('flow sequences retain the intervening structures in physiological order', () => {
  assert.deepEqual(targets('csf').slice(1), ['Left lateral ventricle', 'Interventricular foramen', 'Third ventricle', 'Cerebral aqueduct', 'Fourth ventricle'])
  assert.deepEqual(targets('circulation'), ['Right atrium', 'Right ventricle', 'Pulmonary trunk', 'Left lung', 'Left atrium', 'Left ventricle', 'Ascending aorta'])
  assert.deepEqual(targets('urine'), ['Left renal artery', 'Left kidney', 'Left ureter', 'Urinary bladder', 'Urethra'])
  assert.deepEqual(targets('stress'), ['Hypothalamus', 'Pituitary gland', 'Left adrenal gland', 'Pituitary gland'])
})
