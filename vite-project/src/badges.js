export const BADGE_CATALOG = [
  { id: 'seedling-poet', name: '새싹 시인', desc: '인성보감과 함께 자라나는 모든 학생의 기본 뱃지예요.', accentColor: '#71866a', iconType: 'sprout', isDefault: true },
  { id: 'heart-poet', name: '마음 시인', desc: '시를 쓰고 고쳐 쓰는 과정에서 꾸준히 노력하고, 퇴고를 통해 생각과 표현이 성장한 학생에게 주는 뱃지예요. 시 창작·수정 기록은 과정중심평가와 수업 성찰의 근거로 활용할 수 있어요.', accentColor: '#b78370', iconType: 'laurel', isDefault: false },
  { id: 'korea-university', name: '고려대', desc: '고려대학교의 상징을 담은 응원 뱃지예요.', accentColor: '#a34a55', iconType: 'shield', isDefault: false },
  { id: 'yonsei-university', name: '연세대', desc: '연세대학교의 상징을 담은 응원 뱃지예요.', accentColor: '#6e8da8', iconType: 'laurel', isDefault: false },
  { id: 'oxford', name: '옥스퍼드', desc: '새로운 배움과 탐구를 응원하는 뱃지예요.', accentColor: '#786c91', iconType: 'cap', isDefault: false },
  { id: 'stanford', name: '스탠퍼드', desc: '따뜻한 용기와 도전을 응원하는 뱃지예요.', accentColor: '#ad665a', iconType: 'crown', isDefault: false },
  { id: 'harvard', name: '하버드', desc: '멋진 배움과 성장을 응원하는 뱃지예요.', accentColor: '#a64f59', iconType: 'star', isDefault: false },
  { id: 'seoul-national-university', name: '서울대', desc: '꾸준한 배움과 성장을 응원하는 뱃지예요.', accentColor: '#8b3d48', iconType: 'cap', isDefault: false },
  { id: 'prestigious-university', name: '명문대', desc: '큰 꿈을 향해 노력하는 마음을 응원하는 뱃지예요.', accentColor: '#8b7652', iconType: 'laurel', isDefault: false },
  { id: 'greeting-award', name: '인사상', desc: '복도나 학교에서 다른 선생님께 인사를 잘해 칭찬을 받았을 때 교사가 수여하는 특별 칭찬 뱃지예요.', accentColor: '#71866a', iconType: 'heart', isDefault: false, isTeacherAward: true },
  { id: 'jungpyeong-elementary', name: '중평초', desc: '우리 학교의 배움과 우정을 기념하는 뱃지예요.', accentColor: '#71866a', iconType: 'shield', isDefault: false },
]

// Backward-compatible aliases point to the single source of badge definitions.
export const badgeDefinitions = BADGE_CATALOG
export const defaultBadgeId = BADGE_CATALOG.find(badge => badge.isDefault)?.id || 'seedling-poet'
export const badgeById = Object.fromEntries(BADGE_CATALOG.map(badge => [badge.id, badge]))

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

const iconMarkup = {
  sprout: '<path d="M32 47V29m0 9c-11 0-17-7-17-18 11 0 17 6 17 18Zm0-8c0-10 6-16 17-16 0 11-6 17-17 17Z"/><path d="M21 49h22"/>',
  heart: '<path d="M32 47S16 37 16 26a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11-16 21-16 21Z"/>',
  shield: '<path d="M32 15 48 21v12c0 11-7 18-16 23-9-5-16-12-16-23V21l16-6Z"/><path d="m25 33 5 5 10-12"/>',
  laurel: '<path d="M21 48C10 39 11 25 18 17m25 31c11-9 10-23 3-31"/><path d="M19 23c-6-1-9-5-9-10 7 0 11 3 12 9m-5 8c-6 1-10-2-12-7 6-2 12 0 15 5m1 8c-6 3-11 1-14-3 5-4 11-4 16 0m29-10c6-1 9-5 9-10-7 0-11 3-12 9m5 8c6 1 10-2 12-7-6-2-12 0-15 5m-1 8c6 3 11 1 14-3-5-4-11-4-16 0"/>',
  cap: '<path d="m11 27 21-12 21 12-21 12-21-12Z"/><path d="M19 32v11c8 6 18 6 26 0V32m8-5v16m0 0-4 7h8l-4-7Z"/>',
  crown: '<path d="m13 25 12 9 7-19 7 19 12-9-4 25H17l-4-25Z"/><path d="M20 43h24"/>',
  star: '<path d="m32 13 6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2 6-13Z"/>',
}

/** Build a warm cream medal using only the selected accent and icon type. */
export function renderBadgeSvg(accentColor, iconType) {
  const color = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#71866a'
  const icon = iconMarkup[iconType] || iconMarkup.star
  return `<svg viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="29" fill="#f8f5e9" stroke="${color}" stroke-width="2.5"/><circle cx="32" cy="32" r="24" fill="#fffdf7" stroke="${color}" stroke-opacity=".24"/><g fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${icon}</g></svg>`
}

export function studentBadgeIds(documentData) {
  const ids = Array.isArray(documentData?.badgeIds) ? [...documentData.badgeIds] : []
  if (documentData?.hasBadge && !ids.length && documentData.badgeLabel) {
    const legacyNames = String(documentData.badgeLabel).split(',').map(name => name.trim())
    ids.push(...BADGE_CATALOG.filter(badge => legacyNames.includes(badge.name)).map(badge => badge.id))
  }
  return [...new Set([defaultBadgeId, ...ids.filter(id => badgeById[id])])]
}

export function renderBadge(badgeId, { compact = false } = {}) {
  const badge = badgeById[badgeId]
  if (!badge) return ''
  const name = escapeHtml(badge.name)
  return `<span class="badge-medal${compact ? ' badge-medal-compact' : ''}" title="${name}: ${escapeHtml(badge.desc)}" aria-label="${name}">${renderBadgeSvg(badge.accentColor, badge.iconType)}<span>${name}</span></span>`
}
