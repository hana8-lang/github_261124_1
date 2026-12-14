import { collection, doc, onSnapshot, query, runTransaction, serverTimestamp, where } from 'firebase/firestore'
import { auth, db, isAdminUser, isDemoUser } from './firebaseConfig.js'
import { CLASS_CAPACITY, validateRoleProfile } from './rolesModel.js'

function requireUser(user, targetUid = user?.uid) {
  if (!db || !user?.uid || isDemoUser(user) || auth?.currentUser?.uid !== user.uid || (targetUid !== user.uid && !isAdminUser(user))) {
    throw Object.assign(new Error('로그인과 수정 권한을 확인해 주세요.'), { code: 'roles/forbidden' })
  }
}

export async function sanitizeLegacyRoleBoard(user) {
  requireUser(user)
  if (!isAdminUser(user)) return
  const board = doc(db, 'classRoleBoards', 'main')
  await runTransaction(db, async transaction => {
    const stored = (await transaction.get(board)).data()
    requireUser(user)
    if (stored?.schemaVersion !== 1) return
    const profiles = Object.fromEntries(Object.entries(stored.profiles).map(([uid, oldProfile]) => [
      uid, { ...validateRoleProfile(uid, oldProfile), updatedAt: oldProfile.updatedAt ?? serverTimestamp() },
    ]))
    transaction.set(board, { schemaVersion: 2, profiles, updatedUid: user.uid, updatedAt: serverTimestamp() })
  })
}

export function watchRoleBoard(user, onProfiles, onError) {
  requireUser(user)
  return onSnapshot(doc(db, 'classRoleBoards', 'main'), { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.hasPendingWrites || auth.currentUser?.uid !== user.uid) return
    onProfiles(Object.values(snapshot.data()?.profiles || {}), snapshot.metadata.fromCache)
  }, onError)
}

export function watchRoleWages(user, onRecords, onError) {
  requireUser(user)
  const records = collection(db, 'wageEntries')
  const accessible = isAdminUser(user) ? records : query(records, where('uid', '==', user.uid))
  return onSnapshot(accessible, { includeMetadataChanges: true }, snapshot => {
    if (auth.currentUser?.uid !== user.uid) return
    const recordsForRoles = snapshot.docs.filter(item => !item.metadata.hasPendingWrites).map(item => {
      const { uid, amount, unit, isDemo } = item.data()
      return { uid, amount, unit, isDemo, id: item.id }
    })
    onRecords(recordsForRoles.filter(item => !item.isDemo && !isDemoUser({ uid: item.uid })), snapshot.metadata.fromCache)
  }, onError)
}

export async function saveRoleProfile(user, targetUid, input) {
  requireUser(user, targetUid)
  const profile = validateRoleProfile(targetUid, input)
  const board = doc(db, 'classRoleBoards', 'main')
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(board)
    requireUser(user, targetUid)
    const profiles = snapshot.data()?.profiles || {}
    if (!Object.hasOwn(profiles, targetUid) && Object.keys(profiles).length >= CLASS_CAPACITY) {
      throw Object.assign(new Error('학급 정원 25명이 모두 등록되어 있어요. 선생님께 알려 주세요.'), { code: 'roles/full' })
    }
    transaction.set(board, {
      schemaVersion: 2,
      profiles: { ...profiles, [targetUid]: { ...profile, updatedAt: serverTimestamp() } },
      updatedUid: targetUid,
      updatedAt: serverTimestamp(),
    })
  })
  return profile
}

export async function removeRoleProfile(user, uid) {
  requireUser(user, uid)
  await runTransaction(db, async transaction => {
    const board = doc(db, 'classRoleBoards', 'main')
    const snapshot = await transaction.get(board)
    requireUser(user, uid)
    const profiles = { ...snapshot.data()?.profiles }
    if (!Object.hasOwn(profiles, uid)) return
    delete profiles[uid]
    transaction.set(board, { schemaVersion: 2, profiles, updatedUid: uid, updatedAt: serverTimestamp() })
  })
}

export function rolesErrorMessage(error) {
  if (['roles/invalid-profile', 'roles/full'].includes(error?.code)) return error.message
  if (error?.code === 'roles/forbidden' || error?.code === 'unauthenticated') return '다시 로그인한 뒤 이용해 주세요. 카드는 본인과 교사만 수정할 수 있어요.'
  if (error?.code === 'permission-denied') return '아직 역할 소개를 열 수 없어요. 선생님께 교사 화면의 기존 기록 정리와 규칙 적용을 확인해 달라고 말씀해 주세요.'
  return '연결이 원활하지 않아요. 입력한 내용을 유지하고 있으니 잠시 후 다시 시도해 주세요.'
}
