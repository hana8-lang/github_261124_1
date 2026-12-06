const reviewSignals = [
  {
    reason: '비속어 표현 확인 필요',
    terms: ['씨발', '씨바', 'ㅅㅂ', '병신', '개새끼', '지랄', '좆', 'fuck', 'shit', 'bitch'],
  },
  {
    reason: '위험하거나 자극적인 표현 확인 필요',
    terms: ['자살', '죽고 싶', '죽어버릴래', '죽이고 싶', '죽여버릴', '칼로 찌르', '폭탄 만들', '강간', '고문', '피바다'],
  },
  {
    reason: '성인용 표현 확인 필요',
    terms: ['성관계', '성기', '섹스', '야동', '포르노'],
  },
  {
    reason: '유해 물질 표현 확인 필요',
    terms: ['마약', '필로폰', '대마초'],
  },
]

function isRepeatedWordFlood(text) {
  const words = text.toLocaleLowerCase('ko-KR').split(/[\s.,!?~…·/\\|:;()[\]{}<>"'“”‘’]+/u).filter(Boolean)
  let previous = ''
  let count = 0
  for (const word of words) {
    count = word === previous ? count + 1 : 1
    if (count >= 8) return true
    previous = word
  }
  return false
}

function isRepeatedLineFlood(text) {
  const counts = new Map()
  for (const line of text.split(/\r?\n/u).map(value => value.trim()).filter(value => value.length >= 2)) {
    const count = (counts.get(line) || 0) + 1
    if (count >= 5) return true
    counts.set(line, count)
  }
  return false
}

/** Marks writing for a teacher to review. It never blocks or changes a student's text. */
export function inspectPoemForReview(fields = {}) {
  const text = Object.entries(fields)
    .filter(([key, value]) => key !== 'activityDate' && typeof value === 'string')
    .map(([, value]) => value)
    .join('\n')
  const normalized = text.normalize('NFKC').toLocaleLowerCase('ko-KR')
  const reasons = reviewSignals
    .filter(signal => signal.terms.some(term => normalized.includes(term)))
    .map(signal => signal.reason)

  if (/(.)\1{7,}/su.test(text) || /[!?.,~…]{7,}/u.test(text) || isRepeatedWordFlood(text) || isRepeatedLineFlood(text)) {
    reasons.push('반복·도배 표현 확인 필요')
  }
  if (/[ㄱ-ㅎㅏ-ㅣ]{5,}/u.test(text)) reasons.push('의미 없는 자모 나열 확인 필요')

  const uniqueReasons = [...new Set(reasons)]
  return { needsReview: uniqueReasons.length > 0, reviewReason: uniqueReasons.join(' · ') }
}
