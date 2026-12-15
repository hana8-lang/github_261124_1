export const WRITER_QUESTIONS = [
  {
    question: '빈 화면이나 시 쓰기를 시작할 때 내 마음은?',
    answers: [
      ['A', '무슨 말부터 써야 할지 막막하고 틀릴까 봐 걱정돼요.'],
      ['B', '하고 싶은 말과 장면은 많은데 어떻게 줄이고 나눌지 어려워요.'],
      ['C', '혼자 고민하기보다 AI가 멋진 시를 대신 써 줬으면 좋겠어요.'],
    ],
  },
  {
    question: '시를 쓰다 막힐 때 나는?',
    answers: [
      ['A', '한 줄도 못 쓰고 지웠다 쓰기를 반복해요.'],
      ['B', '문장이 길어져서 이야기가 산으로 가요.'],
      ['C', 'AI에게 “시 한 편 써 줘”라고 부탁하고 싶어요.'],
    ],
  },
  {
    question: '오늘 ‘책책이’와 함께할 때 가장 필요한 도움은?',
    answers: [
      ['A', '부담 없이 첫 줄을 시작할 수 있는 짧은 힌트와 응원'],
      ['B', '내 생각을 시어와 연·행으로 깔끔하게 다듬는 방법'],
      ['C', '답을 대신 써 주는 대신 내 생각을 꺼내 주는 질문'],
    ],
  },
]

export const WRITER_RESULTS = {
  A: { nickname: '조심조심 첫발 시인', description: '시 쓰기에 자신감이 조금 부족한 편이에요! 작은 단어 하나부터 함께 시작해 봐요.', teacher: '자신감 부족형 (첫발 시인)' },
  B: { nickname: '아이디어 보물창고 시인', description: '하고 싶은 말은 많은데 정리가 어려운 편이에요! 넘치는 장면을 콕콕 골라 시로 다듬어 봐요.', teacher: '표현 욕심·퇴고 서툼형 (보물창고 시인)' },
  C: { nickname: 'AI 반짝 질문 탐험가', description: 'AI가 대신 써 줬으면 좋겠다는 마음이 들 때가 있군요! AI에게 맡기기보다 질문 힌트를 받아 나만의 시를 써 봐요.', teacher: '사고 외주화 경향형 (AI 의존 주의)' },
}

export function writerTypeFromAnswers(answers) {
  const counts = { A: 0, B: 0, C: 0 }
  answers.forEach(type => { if (Object.hasOwn(counts, type)) counts[type] += 1 })
  const high = Math.max(...Object.values(counts))
  return [...answers].reverse().find(type => counts[type] === high) || null
}
