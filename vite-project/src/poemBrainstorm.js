export const poemHelperName = '책책이'

export const poemNotebookFields = [
  ['visible', '보이는 것', '빛, 색, 모양 가운데 눈에 남은 것', '그 장면에서 어떤 빛이나 색, 모양이 제일 먼저 눈에 들어오나요?'],
  ['sounds', '들리는 것', '가까이 또는 멀리서 들리는 소리', '그 장면에서 귀를 기울이면 어떤 소리가 들리나요?'],
  ['smellTaste', '냄새와 맛', '떠오르는 향기나 맛', '그 장면에서 떠오르는 냄새나 맛이 있나요?'],
  ['touch', '만져지는 것', '온도, 감촉, 무게', '그 사물을 손에 쥐면 어떤 느낌이 들 것 같나요?'],
  ['metaphor', '비유', '무엇을 무엇처럼 느꼈나요?', '떠올린 사물이나 마음이 무엇을 닮았다고 느꼈나요?'],
  ['repeat', '반복어', '시에서 다시 들려주고 싶은 말', '시에서 한 번 더 들려주고 싶은 말이 있나요?'],
  ['mood', '마음 메모', '그 장면에서 느낀 마음', '그 장면에서 느낀 마음을 어떤 말로 남기고 싶나요?'],
]

export function readPoemBrainstormContext(context) {
  const text = value => typeof value === 'string' ? value.trim().slice(0, 400) : ''
  return {
    scene: text(context?.scene),
    feeling: text(context?.feeling ?? context?.mood),
    object: text(context?.object),
    freeSeed: text(context?.freeSeed ?? context?.free),
    hasSelection: context?.hasSelection === true,
    notes: Object.fromEntries(poemNotebookFields.map(([id]) => [id, text(context?.notes?.[id])])),
  }
}

const sceneMoments = new Map([
  ['비 오는 운동장', '빗물이 고인 운동장 가장자리에 서면'],
  ['햇살이 머무는 창가', '창틀에 내려앉은 햇살을 바라보면'],
  ['하굣길 골목', '집으로 가다 걸음을 멈추어 보면'],
  ['바람 부는 언덕', '언덕 위에서 바람을 맞으면'],
  ['조용한 도서관', '책장을 넘기거나 조용히 앉아 있으면'],
  ['도서관', '책장을 넘기거나 조용히 앉아 있으면'],
])

const preferredSeeds = {
  sounds: ['freeSeed', 'scene', 'object', 'feeling'],
  touch: ['object', 'freeSeed', 'scene', 'feeling'],
  metaphor: ['object', 'feeling', 'freeSeed', 'scene'],
  repeat: ['freeSeed', 'feeling', 'object', 'scene'],
  mood: ['feeling', 'freeSeed', 'scene', 'object'],
}

const contextualQuestions = {
  visible: frame => `${frame}, 어떤 빛이나 색이 가장 먼저 눈에 들어오나요?`,
  sounds: frame => `${frame}, 가장 가까이에서 들릴 것 같은 소리는 무엇인가요?`,
  smellTaste: frame => `${frame}, 공기에서 어떤 냄새나 맛이 떠오르나요?`,
  touch: (frame, cue, kind) => kind === 'object'
    ? `‘${cue}’에 손끝이 닿는다고 상상하면 어떤 온도나 감촉이 느껴지나요?`
    : `${frame}, 손끝으로 만져 보고 싶은 것의 감촉은 어떤가요?`,
  metaphor: frame => `${frame}, 눈에 남은 모습이나 마음이 무엇을 닮았다고 느끼나요?`,
  repeat: frame => `${frame}, 그때의 느낌을 되살리기 위해 어느 말을 반복하고 싶나요?`,
  mood: frame => `${frame}, 그 마음이 드러나는 몸짓이나 표정 한 가지는 무엇인가요?`,
}

export function poemQuestionGuide(target, context) {
  const field = poemNotebookFields.find(([id]) => id === target)
  if (!field) return null
  const [, label, , generalQuestion] = field
  const order = preferredSeeds[target] || ['scene', 'freeSeed', 'object', 'feeling']
  const selectedCard = context.hasSelection && order.find(key => key !== 'freeSeed' && context[key])
  const kind = selectedCard || order.find(key => context[key])
  if (!kind) return { label, cue: '', question: generalQuestion }

  const cue = Array.from(context[kind].replace(/\s+/g, ' ')).slice(0, 64).join('').trimEnd()
  const frame = {
    scene: `‘${cue}’에서 ${sceneMoments.get(cue) || '잠깐 멈추어 둘러보면'}`,
    feeling: `‘${cue}’에 어울리는 순간을 떠올리면`,
    object: `‘${cue}’ 가까이에서 천천히 살펴보면`,
    freeSeed: `‘${cue}’ 속의 한 장면을 떠올리면`,
  }[kind]
  return { label, cue, question: contextualQuestions[target](frame, cue, kind) }
}

export function isGroundedPoemQuestion(text, cue) {
  const questionLine = text.trim().split(/\r?\n/).at(-1)
  return questionLine.endsWith('?') && (!cue || questionLine.includes(cue))
}

export function basicPoemDirection({ scene, feeling, object, freeSeed, notes }) {
  if (!Object.values(notes).some(Boolean)) return ''

  const details = [notes.visible, notes.sounds, notes.smellTaste, notes.touch].filter(Boolean)
  const opening = details[0] || freeSeed || object || scene || notes.mood || '떠올린 장면'
  const nextDetail = details.find(detail => detail !== opening)
  const quote = text => {
    const line = text.replace(/\s+/g, ' ')
    return `‘${line.length > 55 ? `${line.slice(0, 55)}…` : line}’`
  }
  const direction = [
    `첫 행 · ${quote(opening)}에서 기억나는 작은 모습이나 움직임 하나로 시작해 봐요.`,
    nextDetail
      ? `가운데 · ${quote(nextDetail)} 같은 감각을 더해 읽는 사람도 그 장면에 있는 듯하게 써 봐요.`
      : '가운데 · 그 장면에서 무언가 움직이거나 바뀌는 순간을 한 행 더 적어 봐요.',
    notes.mood || feeling
      ? `마지막 · ${quote(notes.mood || feeling)} 같은 마음이 드러나는 모습으로 마무리해 봐요.`
      : '마지막 · 그 장면에서 가장 오래 기억하고 싶은 모습 하나를 남겨 봐요.',
  ]
  if (notes.metaphor) direction.push(`표현 · ${quote(notes.metaphor)} 비유가 장면과 어울리는 곳에 넣어 봐요.`)
  if (notes.repeat) direction.push(`리듬 · ${quote(notes.repeat)} 말을 어느 두 행에서 다시 들려줄지 생각해 봐요.`)
  return direction.join('\n')
}
