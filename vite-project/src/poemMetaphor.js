const hints = {
  'library-page': '종이들이 작은 소리를 내며 깨어나는 장면을 떠올려 보세요.',
  'library-spine': '책등을 나란히 선 친구나 길에 빗대어 보세요.',
  'library-light': '햇살이 책 위에 남긴 모양과 움직임을 찾아보세요.',
  'library-sleeping-paper': '종이들을 잠든 친구처럼 상상해 보세요.',
  'library-sentence-bridge': '문장이 마음과 마음 사이를 잇는 다리가 될 수 있어요.',
  'library-footprintless-sunlight': '발자국 없이 다가온 햇살의 움직임을 그려 보세요.',
  'library-quiet-breath': '도서관의 고요를 숨 쉬는 것처럼 표현해 보세요.',
  'park-wind': '보이지 않는 바람이 무엇을 밀고 가는지 상상해 보세요.',
  'park-shade': '그늘이 잠시 쉬어 가는 자리처럼 느껴지는지 살펴보세요.',
  'park-ripple': '물결이 누군가의 웃음이나 속삭임처럼 번지는 모습을 떠올려 보세요.',
  'park-cloud-shade': '구름이 건넨 그늘 아래 어떤 마음이 쉬고 있을까요?',
  'playground-prints': '발자국이 어디로 이어지는지 한 장면으로 골라 보세요.',
  'playground-field': '흙이 운동화에게 건네는 말을 상상해 보세요.',
  'playground-goal': '골대가 기다리는 마음을 가진 것처럼 표현해 보세요.',
  'playground-running-shadow': '그림자가 누구와 달리기를 하는지 떠올려 보세요.',
  'playground-breathing-track': '트랙이 숨을 고르는 순간을 상상해 보세요.',
  'playground-whistling-wind': '바람의 휘파람에 어떤 기분이 담겼는지 들어 보세요.',
  'classroom-sunlight': '빛이 교실에 살며시 앉은 손님처럼 보이나요?',
  'classroom-chalk': '분필 가루가 작은 별이나 눈처럼 흩어지는 모습을 떠올려 보세요.',
  'classroom-chair': '빈 의자가 기다리는 사람의 마음을 가진 것처럼 써 보세요.',
  'classroom-chalk-stars': '분필 가루가 칠판에 남긴 작은 별자리를 상상해 보세요.',
}

export function poemMetaphorHint(item) {
  return hints[item.id] || (item.kind === 'word'
    ? `‘${item.text}’를 사람이나 풍경에 빗대어 한 장면을 만들어 보세요.`
    : '이 쪽지에서 떠오른 감각 하나를 시어와 연결해 보세요.')
}

export function poemMetaphorNudge(type) {
  return ({
    A: '첫 줄 힌트 · “___은/는 ___처럼”의 빈칸에 이 시어를 넣어 시작해 봐요.',
    B: '장면 고르기 · 모은 시어 중 하나만 골라 두 행으로 나누어 봐요.',
    C: '생각 꺼내기 · 이 시어를 보면 어떤 기억이나 기분이 떠오르나요?',
  })[type] || '마음에 남는 시어 하나를 골라 내 장면과 연결해 봐요.'
}

export function poemMetaphorLine(item) {
  return item.kind === 'word' ? `“${item.text}”처럼 ` : `${item.text}\n`
}

export function poemSceneLens(item, themeId) {
  const parkScenes = {
    'park-wind': ['바람의 편지를 받아 적는 초록 손바닥', '지금 바람이 네게 어떤 말을 건네고 있나요?'],
    'park-shade': ['나뭇잎 사이로 잠시 숨는 작은 그늘', '오늘 잠시 쉬어가고 싶었던 순간은 언제였나요?'],
    'park-ripple': ['하늘의 마음을 몰래 비추는 거울', '네 마음속에 지금 어떤 풍경이 비치고 있나요?'],
    'park-bench-note': ['발걸음이 잠시 숨을 고르는 나무 의자', '오늘 잠시 쉬어가고 싶었던 순간은 언제였나요?'],
    'park-leaf-note': ['내 뒤를 조용히 따라오는 또 하나의 나', '혼자 걷던 길에서 떠올린 생각은 무엇인가요?'],
  }
  if (themeId === 'park' && parkScenes[item.id]) {
    const [seed, question] = parkScenes[item.id]
    return { seed, question }
  }
  return {
    seed: item.kind === 'note' ? item.text : `“${item.text}”처럼 마음에 남은 장면`,
    question: poemMetaphorHint(item).replace(/[.!?]$/, '?'),
  }
}
