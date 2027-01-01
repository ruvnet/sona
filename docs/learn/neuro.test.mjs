import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {neuro,neuroRefs} from '../../dist/learn/neuro.js'

const model=async name=>JSON.parse(await readFile(new URL('../../dist/models/'+name+'.json',import.meta.url)))
const parts=await model('index')
const groups=await model('groups')

test('The Brain group resolves to 93 unique named structures with an explanation each',()=>{
  const brain=groups.find(group=>group.name==='Brain')
  const nerves=new Map(parts.filter(part=>part.layer==='nerves').map(part=>[part.id,part.name]))
  const names=brain.ids.map(id=>nerves.get(id))
  assert.equal(names.length,93)
  assert.equal(new Set(names).size,names.length)
  for (const name of names) assert.ok(name && neuro[name],name)
})

test('Every neural structure, Brain and the pituitary match the shipped atlas by exact name',()=>{
  const expected=parts.filter(p=>p.layer==='nerves'||p.name==='Pituitary gland').map(p=>p.name)
  expected.push('Brain')
  assert.deepEqual(Object.keys(neuro).sort(),expected.sort())
})

test('Explanations and references are complete and contain no unresolved template markers',()=>{
  const used=new Set()
  for(const [name,{role,detail,family,ref}] of Object.entries(neuro)){
    assert.ok(family && role && detail,name)
    assert.ok(role.length<=95 && detail.length<=145,name)
    assert.doesNotMatch([name,role,detail].join(' '),/@|[{}]|undefined/,name)
    const source=neuroRefs[ref]
    assert.ok(source?.label && new URL(source.url).protocol==='https:',name)
    used.add(ref)
  }
  assert.deepEqual(used,new Set(Object.keys(neuroRefs)))
})

test('Visual fields and hand examples use the opposite side after crossing',()=>{
  for(const [side,opposite] of [['Left','right'],['Right','left']]){
    for(const part of ['optic tract','lateral geniculate body','occipital lobe']){
      assert.ok(neuro[side+' '+part].detail.includes(opposite+' half'),side+' '+part)
    }
    for(const part of ['precentral gyrus','postcentral gyrus']){
      assert.ok(neuro[side+' '+part].detail.includes(opposite+' hand'),side+' '+part)
    }
  }
})
