import { collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { deleteObject, ref } from 'firebase/storage'
import { auth, db, isAdminUser, isDemoUser, storage } from './firebaseConfig.js'
import { studentCode, studentLabel } from './accountIdentity.js'
import { activityDrawingUrl, ownedActivityDrawingPath } from './activityDrawing.js'
import { assignPoemRank, isOriginalPoem, rankingForPoem, readPoemRankings } from './poemRankings.js'
import { badgeById, defaultBadgeId, studentBadgeIds } from './badges.js'

export const categoryNames = {
  character: '인성보감', diary: '일기', poem: '시모음', review: '복습공책', wage: '주급기입장',
}
const allowedCollections = ['studentActivities', 'wageEntries']

function requireAdmin(user) {
  if (!db) throw Object.assign(new Error('Firebase 설정을 확인해 주세요.'), { code: 'teacher/not-configured' })
  if (!isAdminUser(user) || !isAdminUser(auth?.currentUser) || auth.currentUser.uid !== user.uid) {
    throw Object.assign(new Error('교사 권한이 필요합니다.'), { code: 'teacher/forbidden' })
  }
}

function omitAccountDetails(data) {
  const privateKeys = ['name', 'displayName', 'email', 'photoURL']
  return Object.fromEntries(Object.entries(data).filter(([key]) => !privateKeys.includes(key)))
}

export function normalizeRecord(collectionName, id, data) {
  const date = data.createdAt?.toDate?.() || new Date(data.clientCreatedAt || '')
  const validDate = date instanceof Date && !Number.isNaN(date.getTime())
  const category = collectionName === 'wageEntries' ? 'wage' : data.category
  return {
    ...omitAccountDetails(data),
    id,
    collectionName,
    key: `${collectionName}/${id}`,
    category,
    categoryLabel: data.mode === 'scrap' || data.type === 'existing' ? '기존 시 스크랩' : categoryNames[category] || '기타 기록',
    fields: data.fields && typeof data.fields === 'object' ? omitAccountDetails(data.fields) : {},
    conversation: Array.isArray(data.conversation) ? data.conversation : [],
    dateKey: /^\d{4}-\d{2}-\d{2}$/.test(data.activityDate || '')
      ? data.activityDate
      : category === 'wage' && /^\d{4}-\d{2}-\d{2}$/.test(data.date || '')
      ? data.date
      : validDate ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(date) : '',
    createdMillis: validDate ? date.getTime() : 0,
  }
}

export function filterTeacherRecords(records, { from = '', to = '', category = '', student = '', studentNumbers = new Map(), rankings = new Map() } = {}) {
  const terms = student.normalize('NFKC').toLocaleLowerCase('ko-KR').trim().split(/\s+/).filter(Boolean)
  return records.filter(record => {
    if (from && (!record.dateKey || record.dateKey < from)) return false
    if (to && (!record.dateKey || record.dateKey > to)) return false
    if (category === 'anthology') {
      if (!isOriginalPoem(record) || !rankingForPoem(rankings.get(record.uid), record.id)?.anthologyEligible) return false
    } else if (category && record.category !== category) return false
    const label = studentLabel({ ...record, studentNumber: studentNumbers.get(record.uid) })
    const identity = `${label} ${studentCode(record.uid)}`.toLocaleLowerCase('ko-KR')
    return terms.every(term => identity.includes(term))
  }).sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdMillis - a.createdMillis || a.key.localeCompare(b.key))
}

export function watchTeacherRecords(user, onChange) {
  requireAdmin(user)
  const rows = { studentActivities: [], wageEntries: [] }
  const loaded = new Set()
  const cache = new Set()
  const errors = {}
  let active = true
  const emit = () => {
    if (!active || !isAdminUser(auth?.currentUser) || auth.currentUser.uid !== user.uid) return
    onChange({ records: Object.values(rows).flat(), loading: loaded.size < 2, fromCache: cache.size > 0, errors: { ...errors } })
  }
  const unsubscribers = allowedCollections.map(name => onSnapshot(collection(db, name), { includeMetadataChanges: true }, snapshot => {
    rows[name] = snapshot.docs.filter(item => !item.metadata.hasPendingWrites)
      .map(item => normalizeRecord(name, item.id, item.data()))
    loaded.add(name)
    if (snapshot.metadata.fromCache) cache.add(name)
    else cache.delete(name)
    delete errors[name]
    emit()
  }, error => {
    rows[name] = []
    loaded.add(name)
    cache.delete(name)
    errors[name] = teacherErrorMessage(error)
    emit()
  }))
  return () => { active = false; unsubscribers.forEach(unsubscribe => unsubscribe()) }
}

export function watchTeacherBadges(user, onChange, onError) {
  requireAdmin(user)
  return onSnapshot(collection(db, 'badges'), snapshot => onChange(snapshot.docs.map(item => ({ uid: item.id, ...item.data() }))), onError)
}

export function watchTeacherStudents(user, onChange, onError) {
  requireAdmin(user)
  return onSnapshot(collection(db, 'users'), snapshot => onChange(snapshot.docs
    .filter(item => !isDemoUser({ uid: item.id }))
    .map(item => ({ uid: item.id, studentNumber: item.data().studentNumber, writerType: ['A', 'B', 'C'].includes(item.data().writerType) ? item.data().writerType : null }))), onError)
}

export async function sanitizeClassRoster(user) {
  requireAdmin(user)
  const directory = await getDocsFromServer(collection(db, 'classDirectory'))
  await Promise.all(directory.docs.filter(item => item.data().publicRoster !== true).map(item => runTransaction(db, async transaction => {
    const entry = (await transaction.get(item.ref)).data()
    requireAdmin(user)
    if (!entry || entry.publicRoster === true) return
    const { studentNumber } = entry
    transaction.set(item.ref, {
      uid: item.id, publicRoster: true, updatedAt: serverTimestamp(),
      ...(Number.isInteger(studentNumber) ? { studentNumber } : {}),
    })
  })))
}

export async function setStudentBadge(user, uid, badgeId, enabled) {
  requireAdmin(user)
  if (!uid || uid.includes('/') || isDemoUser({ uid }) || !badgeById[badgeId] || badgeId === defaultBadgeId) {
    throw Object.assign(new Error('학생 또는 뱃지 정보를 확인해 주세요.'), { code: 'teacher/invalid-record' })
  }
  const badgeRef = doc(db, 'badges', uid)
  const snapshot = await getDocFromServer(badgeRef)
  const ids = studentBadgeIds(snapshot.exists() ? snapshot.data() : null)
  const nextIds = enabled ? [...new Set([...ids, badgeId])] : ids.filter(id => id !== badgeId)
  const labels = nextIds.map(id => badgeById[id].name)
  await setDoc(badgeRef, {
    hasBadge: true,
    badgeIds: nextIds,
    badgeLabel: labels.join(', '),
    grantedBy: user.uid,
    updatedAt: serverTimestamp(),
  })
}

export async function markTeacherActivityReviewed(user, record) {
  requireAdmin(user)
  if (record?.collectionName !== 'studentActivities' || !record.id || record.id.includes('/') || !record.needsReview) {
    throw Object.assign(new Error('확인할 학생 기록을 찾지 못했습니다.'), { code: 'teacher/invalid-review' })
  }
  requireAdmin(user)
  await updateDoc(doc(db, 'studentActivities', record.id), {
    needsReview: false,
    reviewReason: '',
    reviewedBy: user.uid,
    reviewedAt: serverTimestamp(),
  })
}

export async function setTeacherActivityPass(user, record, pass) {
  requireAdmin(user)
  if (record?.collectionName !== 'studentActivities' || record.category !== 'poem' || !record.id || record.id.includes('/') || typeof pass !== 'boolean') {
    throw Object.assign(new Error('PASS 상태를 바꿀 시 기록을 찾지 못했습니다.'), { code: 'teacher/invalid-pass' })
  }
  const activityRef = doc(db, 'studentActivities', record.id)
  const anthologyRef = doc(db, 'classAnthology', record.id)
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(activityRef)
    requireAdmin(user)
    if (!snapshot.exists()) throw Object.assign(new Error('시 기록을 찾지 못했습니다.'), { code: 'teacher/invalid-pass' })
    const activity = snapshot.data()
    if (activity.uid !== record.uid || activity.category !== 'poem' || activity.isDemo === true) {
      throw Object.assign(new Error('학급 시집에 올릴 수 있는 학생 시가 아닙니다.'), { code: 'teacher/invalid-pass' })
    }
    const roster = pass ? await transaction.get(doc(db, 'classDirectory', activity.uid)) : null
    transaction.update(activityRef, { pass })
    if (!pass) { transaction.delete(anthologyRef); return }
    const rosterNumber = roster.data()?.studentNumber
    const studentNumber = Number.isInteger(rosterNumber) && ((rosterNumber >= 1 && rosterNumber <= 14) || (rosterNumber >= 51 && rosterNumber <= 61)) ? rosterNumber : null
    const fields = activity.fields && typeof activity.fields === 'object' ? activity.fields : {}
    const title = String(fields.title || activity.title || '나의 시').slice(0, 160)
    const body = typeof fields.body === 'string' ? fields.body.trim() : ''
    if (!body || body.length > 12000) {
      throw Object.assign(new Error('시 본문이 비어 있거나 너무 길어 시집에 올릴 수 없습니다.'), { code: 'teacher/invalid-pass' })
    }
    const imageUrl = activityDrawingUrl(activity.drawing)
    transaction.set(anthologyRef, {
      title,
      body,
      ...(studentNumber ? { studentNumber } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      createdAt: activity.createdAt,
      updatedAt: serverTimestamp(),
    })
  })
}

export async function publishExistingPassedPoems(user, records) {
  requireAdmin(user)
  const passedPoems = records.filter(record => record?.collectionName === 'studentActivities' && record.category === 'poem' && record.pass === true && !record.isDemo)
  for (const record of passedPoems) {
    requireAdmin(user)
    await setTeacherActivityPass(user, record, true)
  }
}

export async function deleteTeacherRecord(user, record) {
  requireAdmin(user)
  if (!allowedCollections.includes(record.collectionName) || !record.id || record.id.includes('/')) {
    throw Object.assign(new Error('삭제할 기록을 확인해 주세요.'), { code: 'teacher/invalid-record' })
  }
  const documentRef = doc(db, record.collectionName, record.id)
  // Read the current server copy instead of trusting a stale card or its image path.
  const snapshot = await getDocFromServer(documentRef)
  if (!snapshot.exists()) return { alreadyDeleted: true }
  const current = snapshot.data()
  let imageDeleted = false
  if (record.collectionName === 'studentActivities' && current.drawing) {
    const expectedPath = ownedActivityDrawingPath(current.drawing, current.uid, record.id)
    if (!expectedPath) {
      throw Object.assign(new Error('연결된 그림 경로를 확인해 주세요.'), { code: 'teacher/invalid-image-path' })
    }
    requireAdmin(user)
    if (!storage) throw Object.assign(new Error('그림 보관함이 설정되지 않았습니다.'), { code: 'storage/no-default-bucket' })
    try {
      await deleteObject(ref(storage, expectedPath))
      imageDeleted = true
    } catch (error) {
      // Retry safely if the image was removed but the previous document delete failed.
      if (error.code !== 'storage/object-not-found') throw error
      imageDeleted = true
    }
  }
  requireAdmin(user)
  try {
    if (record.collectionName === 'studentActivities' && current.category === 'poem') {
      await runTransaction(db, async transaction => {
        const latest = (await transaction.get(documentRef)).data()
        if (!latest) return
        if (latest.drawing?.storagePath !== current.drawing?.storagePath || Boolean(latest.drawing) !== Boolean(current.drawing)) {
          throw Object.assign(new Error('시화가 바뀌었어요. 최신 기록을 다시 열어 주세요.'), { code: 'teacher/drawing-changed' })
        }
        const rankingRef = doc(db, 'poemRankings', latest.uid)
        const ranks = readPoemRankings((await transaction.get(rankingRef)).data())
        requireAdmin(user)
        if (rankingForPoem(ranks, record.id)) {
          transaction.set(rankingRef, { ...assignPoemRank(ranks, record.id, null), updatedAt: serverTimestamp() })
        }
        transaction.delete(doc(db, 'classAnthology', record.id))
        transaction.delete(documentRef)
      })
    } else await deleteDoc(documentRef)
  } catch (error) {
    if (error.code === 'teacher/drawing-changed') throw error
    if (imageDeleted) throw Object.assign(new Error('그림은 삭제했지만 글 기록을 삭제하지 못했습니다. 같은 기록의 삭제를 다시 시도해 주세요.'), { code: 'teacher/partial-delete', cause: error })
    throw error
  }
  return { alreadyDeleted: false }
}

export function teacherErrorMessage(error) {
  switch (error?.code) {
    case 'teacher/forbidden':
    case 'unauthenticated':
    case 'storage/unauthenticated': return '교사 로그인 상태를 확인해 주세요.'
    case 'permission-denied':
    case 'storage/unauthorized': return '조회 또는 삭제 권한이 없습니다. Firebase 보안 규칙의 관리자 UID를 확인해 주세요.'
    case 'storage/no-default-bucket': return '연결된 그림을 삭제하려면 Firebase Storage를 설정해 주세요.'
    case 'unavailable':
    case 'deadline-exceeded':
    case 'storage/retry-limit-exceeded': return '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'
    case 'teacher/partial-delete': return error.message
    case 'teacher/drawing-changed': return error.message
    case 'teacher/invalid-image-path': return '기록과 그림의 경로가 일치하지 않아 삭제를 중단했습니다.'
    case 'teacher/invalid-record': return '삭제할 기록을 확인해 주세요.'
    default: return '기록을 처리하지 못했습니다. Firebase 설정과 연결 상태를 확인해 주세요.'
  }
}
