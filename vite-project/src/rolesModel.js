export const CLASS_CAPACITY = 25
export const ROLE_FIELDS = {
  universal: '만능이', measure: '측정·계산', inflation: '물가·인플레이션', budget: '예산·단가', words: '기록·어휘',
}
export const CHARACTER_OPTIONS = {
  hair: { short: '짧은 머리', bob: '단발머리', wavy: '물결 머리', curly: '곱슬머리' },
  expression: { smile: '미소', bright: '활짝 웃음', calm: '차분함', wink: '윙크' },
  accessory: { none: '소품 없음', glasses: '안경', book: '책', cap: '모자' },
}
export const DEFAULT_CHARACTER = { hair: 'short', expression: 'smile', accessory: 'none', background: '#e6eddc' }

// Account identifiers are kept in option values, never used as visible names.
export function roleStudentChoices(user, profiles, wages) {
  const registered = new Set(profiles.map(profile => profile.uid))
  const accounts = new Map()
  for (const person of [...wages, user]) {
    if (!person?.uid || registered.has(person.uid)) continue
    const previous = accounts.get(person.uid)
    const email = person.email || previous?.email || ''
    accounts.set(person.uid, {
      uid: person.uid,
      displayName: person.displayName || previous?.displayName || email.split('@')[0] || (person.uid === user?.uid ? '현재 로그인한 계정' : '이름 미등록 학생'),
      email,
      isSelf: person.uid === user?.uid,
    })
  }
  return [...accounts.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko-KR') || a.email.localeCompare(b.email))
}

export function normalizeCharacter(value = {}) {
  value ||= {}
  return {
    ...Object.fromEntries(Object.entries(CHARACTER_OPTIONS).map(([key, options]) => [key, Object.hasOwn(options, value[key]) ? value[key] : DEFAULT_CHARACTER[key]])),
    background: typeof value.background === 'string' && /^#[0-9a-f]{6}$/i.test(value.background) ? value.background : DEFAULT_CHARACTER.background,
  }
}

export function validateRoleProfile(uid, input) {
  const fail = message => { throw Object.assign(new Error(message), { code: 'roles/invalid-profile' }) }
  if (typeof uid !== 'string' || !uid.trim() || uid.length > 128 || /[/\u0000-\u001f]/.test(uid)) fail('학생 계정을 선택해 주세요.')
  const displayName = String(input.displayName || '').trim()
  if (!displayName || displayName.length > 40) fail('학생 이름은 1~40자로 적어 주세요.')
  if (!Array.isArray(input.roles) || input.roles.length < 1 || input.roles.length > 2) fail('역할은 1개 또는 2개만 등록할 수 있어요.')
  const roles = input.roles.map(role => ({ name: String(role.name || '').trim(), field: role.field }))
  if (roles.some(role => !role.name || role.name.length > 40 || !Object.hasOwn(ROLE_FIELDS, role.field))) fail('역할 이름과 분야를 확인해 주세요.')
  if (roles.length === 2 && roles[0].name === roles[1].name && roles[0].field === roles[1].field) fail('두 번째 역할은 첫 번째 역할과 다르게 적어 주세요.')
  const guide = String(input.guide || '').trim()
  const connectionMemo = String(input.connectionMemo || '').trim()
  if (guide.length > 3000 || connectionMemo.length > 2000) fail('설명서는 3,000자, 연결 메모는 2,000자 이내로 적어 주세요.')
  return { uid, displayName, roles, character: normalizeCharacter(input.character), guide, connectionMemo }
}

export function roleStats(profiles) {
  return {
    capacity: CLASS_CAPACITY, students: profiles.length,
    roles: profiles.reduce((sum, profile) => sum + profile.roles.length, 0),
    doubleRoles: profiles.filter(profile => profile.roles.length === 2).length,
  }
}

export function filterRoleProfiles(profiles, { field = '', count = '', search = '' } = {}) {
  const terms = search.normalize('NFKC').toLocaleLowerCase('ko-KR').trim().split(/\s+/).filter(Boolean)
  return profiles.filter(profile => {
    if (field && !profile.roles.some(role => role.field === field)) return false
    if (count && profile.roles.length !== Number(count)) return false
    const text = [profile.displayName, ...profile.roles.flatMap(role => [role.name, ROLE_FIELDS[role.field]]), profile.guide, profile.connectionMemo].join(' ').normalize('NFKC').toLocaleLowerCase('ko-KR')
    return terms.every(term => text.includes(term))
  }).sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko-KR') || a.uid.localeCompare(b.uid))
}

export function summarizeWages(records) {
  const summaries = new Map()
  records.forEach(record => {
    if (!record.uid) return
    const summary = summaries.get(record.uid) || { count: 0, won: 0, points: 0 }
    summary.count += 1
    const amount = Number(record.amount)
    if (Number.isFinite(amount) && amount >= 0) {
      if (record.unit === 'won') summary.won += amount
      if (record.unit === 'points') summary.points += amount
    }
    summaries.set(record.uid, summary)
  })
  return summaries
}

export function characterSVG(value) {
  const c = normalizeCharacter(value)
  const hair = {
    short: '<path d="M48 77q-6-42 33-43 39-4 35 40l-17-18-14 6-19-9z"/>',
    bob: '<path d="M43 106V68q0-35 38-35t38 35v38l-19-7V61L63 55v45z"/><path d="M53 60q13-32 41-21l18 23-30-6-13 9z"/>',
    wavy: '<path d="M46 102q-19-16-4-34-7-36 28-35 27-15 44 12 27 9 12 36 12 20-12 27l-14-15V61q-21 6-33-6l-8 42z"/>',
    curly: '<path d="M47 81q-21-11-8-26-2-22 20-22 12-20 29-8 25-10 32 13 24 4 13 27 8 15-15 20l-15-26-17 5-18-8z"/>',
  }[c.hair]
  const eyes = c.expression === 'wink'
    ? '<circle cx="67" cy="81" r="3"/><path d="m91 81 8-2" fill="none" stroke="#584437" stroke-width="3" stroke-linecap="round"/>'
    : c.expression === 'bright'
      ? '<path d="m63 82 5-4 5 4m16 0 5-4 5 4" fill="none" stroke="#584437" stroke-width="3" stroke-linecap="round"/>'
      : '<circle cx="68" cy="81" r="3"/><circle cx="95" cy="81" r="3"/>'
  const mouth = c.expression === 'calm' ? '<path d="M77 97h10"/>' : c.expression === 'bright' ? '<path d="M74 94q8 16 17 0z" fill="#b16d58"/>' : '<path d="M75 95q7 7 14 0"/>'
  const accessory = {
    none: '', glasses: '<g fill="none" stroke="#6d714f" stroke-width="3"><rect x="57" y="73" width="23" height="17" rx="6"/><rect x="84" y="73" width="23" height="17" rx="6"/><path d="M80 79h4"/></g>',
    book: '<path d="M58 126q12-7 23 0 12-7 24 0v26q-12-6-24 0-11-6-23 0z" fill="#eee1c6" stroke="#9b9b72" stroke-width="2"/><path d="M81 126v26" stroke="#9b9b72" stroke-width="2"/>',
    cap: '<path d="M46 57q0-30 36-30t36 30z" fill="#7e9364"/><path d="M69 54h59q10 0 4 8H69z" fill="#5e764d"/>',
  }[c.accessory]
  return `<svg viewBox="0 0 164 164" role="img" aria-label="학생이 꾸민 캐릭터" xmlns="http://www.w3.org/2000/svg"><rect width="164" height="164" rx="30" fill="${c.background}"/><circle cx="131" cy="31" r="7" fill="#fff" opacity=".55"/><path d="M37 164v-24q0-32 45-32t45 32v24" fill="#879b70"/><path d="M71 106v15q11 12 22 0v-15" fill="#edc8a6"/><g fill="#584437">${hair}</g><ellipse cx="82" cy="80" rx="32" ry="36" fill="#f3d4b5"/><path d="M51 66q5-33 32-30 24-1 30 30L95 51 81 58 66 52z" fill="#584437"/><ellipse cx="60" cy="92" rx="6" ry="3" fill="#e6aa97" opacity=".65"/><ellipse cx="103" cy="92" rx="6" ry="3" fill="#e6aa97" opacity=".65"/><g fill="#584437">${eyes}</g><g fill="none" stroke="#a86f5c" stroke-width="2.5" stroke-linecap="round">${mouth}</g>${accessory}</svg>`
}
