import { doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { auth, db, isAdminUser } from './firebaseConfig.js'

export const classFeatureDefaults = Object.freeze({
  showRecentDiary: true,
  showBadgeBoard: true,
  showTestAccountLogin: false,
  enablePoemHelper: true,
})

function readFeatures(data) {
  return Object.fromEntries(Object.entries(classFeatureDefaults).map(([key, fallback]) => [
    key, typeof data?.[key] === 'boolean' ? data[key] : fallback,
  ]))
}

export function watchClassFeatures(onChange, onError) {
  if (!db) return () => {}
  return onSnapshot(doc(db, 'settings', 'classFeatures'), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onChange(readFeatures(snapshot.data()))
  }, onError)
}

function requireAdmin(user) {
  if (!db || !isAdminUser(user) || !isAdminUser(auth?.currentUser) || auth.currentUser.uid !== user.uid) {
    throw Object.assign(new Error('교사 권한이 필요합니다.'), { code: 'teacher/forbidden' })
  }
}

export async function setClassFeature(user, key, enabled) {
  requireAdmin(user)
  if (!Object.hasOwn(classFeatureDefaults, key) || typeof enabled !== 'boolean') {
    throw new TypeError('올바른 학급 기능을 선택해 주세요.')
  }

  const settings = doc(db, 'settings', 'classFeatures')
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(settings)
    requireAdmin(user)
    const features = { ...readFeatures(snapshot.data()), [key]: enabled }
    transaction.set(settings, features)
    return features
  })
}
