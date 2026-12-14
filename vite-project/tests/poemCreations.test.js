import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { poemCardIllustration } from '../src/poemCardIllustrations.js'
import { poemQuestionGuide, readPoemBrainstormContext } from '../src/poemBrainstorm.js'
import { assignPoemRank, isOriginalPoem, readPoemRankings, rankingForPoem } from '../src/poemRankings.js'

test('every registered card has a distinct inline illustration and each category has a fallback', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8')
  const illustrations = new Set()
  const fallbacks = Object.fromEntries(['scene', 'mood', 'object'].map(category => [category, poemCardIllustration(category, '새로운 시상')]))
  assert.equal(new Set(Object.values(fallbacks)).size, 3)
  for (const category of Object.keys(fallbacks)) {
    const line = source.match(new RegExp('^  ' + category + ': \\[([^\\n]+)\\],$', 'm'))[1]
    const labels = Array.from(line.matchAll(/'([^']+)'/g), match => match[1])
    for (const label of labels) {
      const art = poemCardIllustration(category, label)
      assert.match(art, /^<svg\b/)
      assert.doesNotMatch(art, /<image|href=/)
      assert.equal(illustrations.has(art), false, label)
      illustrations.add(art)
    }
  }
  assert.ok(illustrations.size >= 15)
})

test('selected card wins over a free seed when grounding an ongoing question', () => {
  const cue = readPoemBrainstormContext({ scene: '조용한 도서관', freeSeed: '종이 달' })
  assert.equal(poemQuestionGuide('sounds', cue).cue, '종이 달')
  const selected = readPoemBrainstormContext({ ...cue, hasSelection: true })
  assert.match(poemQuestionGuide('visible', selected).question, /조용한 도서관.*책장을 넘기/)
  assert.equal(poemQuestionGuide('sounds', selected).cue, '조용한 도서관')
  assert.equal(poemQuestionGuide('visible', readPoemBrainstormContext({})).cue, '')
})

test('moving poems between ranks clears the old slot and displaces the previous holder', () => {
  let ranks = readPoemRankings()
  ranks = assignPoemRank(ranks, 'old', 1)
  ranks = assignPoemRank(ranks, 'mine', 3)
  assert.deepEqual(rankingForPoem(ranks, 'mine'), { poemId: 'mine', bestRank: 3, anthologyEligible: false })
  ranks = assignPoemRank(ranks, 'mine', 1)
  assert.deepEqual(ranks, { first: { poemId: 'mine', bestRank: 1, anthologyEligible: true }, second: null, third: null })
  ranks = assignPoemRank(ranks, 'mine', null)
  assert.deepEqual(ranks, readPoemRankings())
  assert.equal(isOriginalPoem({ category: 'poem' }), true)
  assert.equal(isOriginalPoem({ category: 'poem', mode: 'scrap' }), false)
})
