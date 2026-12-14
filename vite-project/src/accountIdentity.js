export const DEMO_LABEL = 'sn'

export function studentCode(uid = '') {
  let hash = 2166136261
  for (const character of typeof uid === 'string' ? uid : '') hash = Math.imul(hash ^ character.codePointAt(0), 16777619)
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, '0')
}

export function studentLabel(identity) {
  const { uid, studentNumber, isDemo } = identity ?? {}
  if (Number.isInteger(studentNumber) && !isDemo) return `${studentNumber}번 학생`
  const label = isDemo ? DEMO_LABEL : '학생'
  return uid ? `${label} · ${studentCode(uid)}` : label
}
