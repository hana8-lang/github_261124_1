import assert from 'node:assert/strict'
import test from 'node:test'
import { isGroundedPoemQuestion, poemNotebookFields, poemQuestionGuide, readPoemBrainstormContext } from '../src/poemBrainstorm.js'

test('a chosen scene changes the sensory question itself', () => {
  const context = readPoemBrainstormContext({ scene: ' 조용한 도서관 ' })
  const guide = poemQuestionGuide('visible', context)
  assert.equal(guide.cue, '조용한 도서관')
  assert.match(guide.question, /도서관.*책장을 넘기거나.*빛이나 색/)
  assert.match(poemQuestionGuide('sounds', context).question, /도서관.*소리/)
})

test('follow-up fields draw from the relevant free seed, object, and feeling', () => {
  const context = readPoemBrainstormContext({
    scene: '조용한 도서관', feeling: '용기 내는 마음', object: '연필 끝', freeSeed: '창가에 남은 노란빛',
  })
  assert.match(poemQuestionGuide('sounds', context).question, /창가에 남은 노란빛.*소리/)
  assert.match(poemQuestionGuide('touch', context).question, /연필 끝.*감촉/)
  assert.match(poemQuestionGuide('mood', context).question, /용기 내는 마음.*몸짓이나 표정/)
})

test('blank cards keep the general questions and free-only prompts stay specific', () => {
  const context = readPoemBrainstormContext({ scene: ' ', feeling: '', object: null })
  for (const [id, label, , question] of poemNotebookFields) {
    assert.deepEqual(poemQuestionGuide(id, context), { label, cue: '', question })
  }
  const freeOnly = readPoemBrainstormContext({ freeSeed: '운동장 가로등이 켜지는 저녁' })
  assert.match(poemQuestionGuide('visible', freeOnly).question, /운동장 가로등이 켜지는 저녁.*빛이나 색/)
})

test('the AI must mention the cue in the question, not just its feedback', () => {
  assert.equal(isGroundedPoemQuestion('조용한 도서관을 골랐군요.\n무엇이 보이나요?', '조용한 도서관'), false)
  assert.equal(isGroundedPoemQuestion('그 색이 선명하겠어요.\n조용한 도서관에서 어떤 빛이 보이나요?', '조용한 도서관'), true)
  assert.equal(isGroundedPoemQuestion('어떤 빛이 보이나요?', ''), true)
})
