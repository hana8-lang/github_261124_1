import assert from 'node:assert/strict'
import test from 'node:test'
import { createPoemWorld } from '../src/poemExplorerScenes.js'
import { poemSpaceForScene, poemSpaceLabels } from '../src/poemExplorerThemes.js'

test('scene cards recommend their spaces and apply rain to the playground only', () => {
  const expected = [
    ['비 오는 운동장', 'playground', true],
    ['비가 내리는 축구장', 'playground', true],
    ['텅 빈 운동장', 'playground', false],
    ['햇살이 머무는 창가', 'classroom', false],
    ['조용한 도서관', 'library', false],
    ['빗속의 열람실', 'library', false],
    ['바람 부는 언덕', 'park', false],
    ['하굣길 골목', 'park', false],
    ['낯선 길', 'park', false],
  ]
  for (const [scene, themeId, rainy] of expected) {
    assert.deepEqual(poemSpaceForScene(scene), { themeId, rainy })
  }
})

test('playground weather keeps shared collectibles stable and disposes the animated rain', () => {
  const clear = createPoemWorld('playground')
  const wet = createPoemWorld('playground', { rainy: true })
  let disposed = 0
  try {
    assert.equal(clear.rain, null)
    assert.equal(wet.title, '비 오는 운동장')
    assert.equal(wet.items.length, 5)
    assert.equal(new Set(wet.items.map(({ id }) => id)).size, 5)
    assert.ok(wet.items.some(({ text }) => text === '젖은 운동화'))
    assert.ok(wet.items.some(({ text }) => text === '물웅덩이'))
    assert.ok(wet.items.some(({ kind, text }) => kind === 'note' && text.includes('빗방울 소리')))
    const dryItems = new Map(clear.items.map(({ id, text }) => [id, text]))
    const shared = wet.items.filter(({ id }) => dryItems.has(id))
    assert.equal(shared.length, 2)
    for (const { id, text } of shared) assert.equal(text, dryItems.get(id))

    const lines = wet.scene.children.find(node => node.isLineSegments)
    const position = lines.geometry.getAttribute('position')
    const oldVersion = position.version
    wet.rain.update(.03, { x: 3, z: 4 })
    assert.equal(position.version, oldVersion + 1)
    lines.geometry.addEventListener('dispose', () => { disposed += 1 })
    lines.material.addEventListener('dispose', () => { disposed += 1 })
  } finally {
    wet.dispose()
    clear.dispose()
  }
  assert.equal(disposed, 2)
})

test('every recommendation and alternate space has its own collection', () => {
  const seen = new Set()
  for (const [theme, title] of Object.entries(poemSpaceLabels)) {
    const world = createPoemWorld(theme, { rainy: theme !== 'playground' })
    try {
      assert.equal(world.title, title)
      assert.equal(world.rain, null)
      assert.equal(world.items.filter(item => item.kind === 'word').length, 3)
      assert.equal(world.items.filter(item => item.kind === 'note').length, 2)
      for (const { id } of world.items) {
        assert.equal(seen.has(id), false)
        seen.add(id)
      }
    } finally {
      world.dispose()
    }
  }
})
