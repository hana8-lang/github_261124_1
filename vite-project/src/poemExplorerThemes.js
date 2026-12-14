export const poemSpaceLabels = Object.freeze({
  playground: '운동장',
  library: '도서관',
  park: '공원',
  classroom: '교실',
})

const sceneSpaces = [
  [/운동장|트랙|축구장|농구장/, 'playground'],
  [/도서관|서가|열람실/, 'library'],
  [/교실|창가|창문|칠판/, 'classroom'],
  [/공원|언덕|산책|하굣길|골목/, 'park'],
]

export function poemSpaceForScene(scene) {
  const themeId = sceneSpaces.find(([pattern]) => pattern.test(scene))?.[1] || 'park'
  const rainy = themeId === 'playground' && /비(?:가)?\s*(?:오|내리|내린|내려)|빗방울|빗속|소나기|장맛비/.test(scene)
  return { themeId, rainy }
}
