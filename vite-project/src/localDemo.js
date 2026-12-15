const storageKey = 'inSeongBogam.localDemo.v1'
const sessionKey = 'inSeongBogam.localDemo.active'
const memory = { activities: [], writerType: null, poemRanks: null }

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    if (saved && typeof saved === 'object') Object.assign(memory, saved)
  } catch {}
  return memory
}

function persist() {
  try { sessionStorage.setItem(storageKey, JSON.stringify(memory)) } catch {}
}

export function enableLocalDemoSession() {
  try { sessionStorage.removeItem(storageKey); sessionStorage.setItem(sessionKey, '1') } catch {}
  memory.activities = []
  memory.writerType = null
  memory.poemRanks = null
}

export function clearLocalDemoSession() {
  try { sessionStorage.removeItem(sessionKey) } catch {}
}

export function isLocalDemoSession() {
  try { return sessionStorage.getItem(sessionKey) === '1' || new URLSearchParams(window.location.search).get('localDemo') === '1' } catch { return false }
}

export function isLocalDemoUser(user) {
  return user?.isLocalDemo === true || user?.uid === 'local-DEMO1215'
}

export function createLocalDemoUser() {
  return { uid: 'local-DEMO1215', isAnonymous: true, isLocalDemo: true, schoolCode: 'sn', testId: 'sn', displayName: '\ud559\uc0dd \u00b7 DEMO1215' }
}

export function getLocalDemoWriterType() {
  const value = load().writerType
  return ['A', 'B', 'C'].includes(value) ? value : null
}

export function saveLocalDemoWriterType(value) {
  if (!['A', 'B', 'C'].includes(value)) return
  load().writerType = value
  persist()
}

export function getLocalDemoActivities() {
  return [...load().activities]
}

export function saveLocalDemoActivity(record) {
  const rows = load().activities
  const index = rows.findIndex(item => item.id === record.id)
  if (index < 0) rows.push(record)
  else rows[index] = record
  persist()
  return record
}

export function getLocalDemoPoemRanks() {
  return load().poemRanks
}

export function saveLocalDemoPoemRanks(ranks) {
  load().poemRanks = ranks
  persist()
}

export function getLocalDemoAnthology() {
  return load().activities.filter(item => item.category === 'poem' && item.type !== 'existing' && item.mode !== 'scrap')
    .map(item => ({ id: item.id, title: item.fields?.title || item.title || '', body: item.fields?.body || '', imageUrl: item.drawing?.downloadURL || '', studentNumber: null, createdAt: null }))
}
