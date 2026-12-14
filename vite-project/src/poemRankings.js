export const poemRankSlots = ['first', 'second', 'third']

export function isOriginalPoem(record) {
  return record?.category === 'poem' && record.mode !== 'scrap' && record.type !== 'existing'
}

export function isPoemDocumentId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 1500 && !value.includes('/')
}

function rankEntry(poemId, bestRank) {
  return { poemId, bestRank, anthologyEligible: bestRank <= 2 }
}

export function readPoemRankings(data) {
  return Object.fromEntries(poemRankSlots.map((slot, index) => {
    const poemId = data?.[slot]?.poemId
    return [slot, isPoemDocumentId(poemId) ? rankEntry(poemId, index + 1) : null]
  }))
}

export function rankingForPoem(rankings, poemId) {
  return poemRankSlots.map(slot => rankings?.[slot]).find(entry => entry?.poemId === poemId)
}

export function assignPoemRank(rankings, poemId, rank) {
  return Object.fromEntries(poemRankSlots.map((slot, index) => {
    if (rank === index + 1) return [slot, rankEntry(poemId, rank)]
    return [slot, rankings[slot]?.poemId === poemId ? null : rankings[slot]]
  }))
}

export function poemRankBadges(entry) {
  if (!entry) return ''
  return `<span class="poem-rank-badges"><span class="poem-rank-badge">베스트 ${entry.bestRank}위</span>${entry.anthologyEligible ? '<span class="poem-rank-badge anthology-badge">문집 수록 대상</span>' : ''}</span>`
}
