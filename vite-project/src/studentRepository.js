import { collection, doc, getDoc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'
import { auth, db, isDemoUser, storage } from './firebaseConfig.js'
import { DEMO_LABEL } from './accountIdentity.js'
import { studentBadgeIds } from './badges.js'
import { activityDrawingPath, ownedActivityDrawingPath } from './activityDrawing.js'
import { getLocalDemoActivities, getLocalDemoWriterType, isLocalDemoUser, saveLocalDemoActivity, saveLocalDemoWriterType } from './localDemo.js'

function requireUser(user) {
  if (!db) throw Object.assign(new Error('Firebase 설정을 확인해 주세요.'), { code: 'app/not-configured' })
  if (!user?.uid || auth?.currentUser?.uid !== user.uid) {
    throw Object.assign(new Error('로그인을 다시 확인해 주세요.'), { code: 'app/auth-required' })
  }
}

function userInfo(user) {
  return {
    uid: user.uid,
    ...(isDemoUser(user) ? { isDemo: true, testId: DEMO_LABEL } : {}),
  }
}

export const CLASS_ATTENDANCE_NUMBERS = [...Array.from({ length: 14 }, (_, index) => index + 1), ...Array.from({ length: 11 }, (_, index) => index + 51)]

function isClassAttendanceNumber(value) {
  return Number.isInteger(value) && CLASS_ATTENDANCE_NUMBERS.includes(value)
}

export async function getMyStudentNumber(user) {
  if (isLocalDemoUser(user)) return null
  requireUser(user)
  const [profile, directory] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'classDirectory', user.uid)),
  ])
  const value = profile.data()?.studentNumber ?? directory.data()?.studentNumber
  return isClassAttendanceNumber(value) ? value : null
}

export async function ensureStudentProfile(user) {
  if (isLocalDemoUser(user)) return
  requireUser(user)
  if (isDemoUser(user)) return
  await writeStudentProfile(user)
}

function writeStudentProfile(user, selectedNumber) {
  const userRef = doc(db, 'users', user.uid)
  const directoryRef = doc(db, 'classDirectory', user.uid)
  return runTransaction(db, async transaction => {
    const [profile, directory] = await Promise.all([transaction.get(userRef), transaction.get(directoryRef)])
    requireUser(user)
    const savedNumber = profile.data()?.studentNumber ?? directory.data()?.studentNumber
    if (selectedNumber && isClassAttendanceNumber(savedNumber) && savedNumber !== selectedNumber) {
      throw Object.assign(new Error('출석번호는 한 번 등록하면 바꿀 수 없어요.'), { code: 'app/student-number-already-set' })
    }
    const number = isClassAttendanceNumber(savedNumber) ? savedNumber : selectedNumber
    const data = { uid: user.uid, ...(number ? { studentNumber: number } : {}) }
    const writerType = profile.data()?.writerType
    transaction.set(userRef, { ...data, ...(writerType === 'A' || writerType === 'B' || writerType === 'C' ? { writerType } : {}), lastLoginAt: serverTimestamp() })
    transaction.set(directoryRef, { ...data, publicRoster: true, updatedAt: serverTimestamp() })
    return number
  })
}

export async function saveWriterType(user, writerType) {
  if (isLocalDemoUser(user)) { saveLocalDemoWriterType(writerType); return }
  requireUser(user)
  if (isDemoUser(user)) throw Object.assign(new Error('체험 계정에서는 유형을 저장할 수 없어요.'), { code: 'app/demo-account' })
  if (!['A', 'B', 'C'].includes(writerType)) throw Object.assign(new Error('시인 유형을 확인해 주세요.'), { code: 'app/invalid-writer-type' })
  await ensureStudentProfile(user)
  await setDoc(doc(db, 'users', user.uid), { writerType }, { merge: true })
}

export async function getMyWriterType(user) {
  if (isLocalDemoUser(user)) return getLocalDemoWriterType()
  requireUser(user)
  if (isDemoUser(user)) return null
  const snapshot = await getDoc(doc(db, 'users', user.uid))
  const writerType = snapshot.data()?.writerType
  return ['A', 'B', 'C'].includes(writerType) ? writerType : null
}

function classRoster(...conditions) {
  return query(collection(db, 'classDirectory'), where('publicRoster', '==', true), ...conditions)
}

export async function saveStudentNumber(user, studentNumber) {
  requireUser(user)
  if (isDemoUser(user)) throw Object.assign(new Error('출석번호는 일반 학생 계정으로 등록할 수 있어요.'), { code: 'app/demo-account' })
  if (!isClassAttendanceNumber(studentNumber)) {
    throw Object.assign(new Error('1~14번 또는 51~61번 중에서 선택해 주세요.'), { code: 'app/invalid-student-number' })
  }
  const savedNumber = await getMyStudentNumber(user)
  if (savedNumber) {
    if (savedNumber !== studentNumber) throw Object.assign(new Error('출석번호는 한 번 등록하면 바꿀 수 없어요.'), { code: 'app/student-number-already-set' })
    return writeStudentProfile(user, savedNumber)
  }

  const duplicates = await getDocs(classRoster(where('studentNumber', '==', studentNumber)))
  if (duplicates.docs.some(item => item.id !== user.uid)) {
    throw Object.assign(new Error('이미 등록된 번호예요. 본인의 출석번호를 다시 확인해 주세요.'), { code: 'app/student-number-in-use' })
  }

  return writeStudentProfile(user, studentNumber)
}

export async function saveActivity({ id, user, category, categoryLabel, mode = '', type = '', activityDate = '', needsReview = false, reviewReason = '', fields, conversation, turns, drawing, editing = false, clientCreatedAt, onProgress = () => {} }) {
  if (isLocalDemoUser(user)) {
    let localDrawing = null
    if (drawing?.blob && typeof FileReader !== 'undefined') {
      try {
        const downloadURL = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(drawing.blob)
        })
        if (downloadURL) localDrawing = { downloadURL, contentType: 'image/png' }
      } catch {}
    }
    onProgress('이 기기에 임시 저장하고 있어요.')
    const record = {
      id, uid: user.uid, isDemo: true, testId: 'sn', category, categoryLabel, mode, type,
      activityDate, needsReview: Boolean(needsReview), reviewReason: needsReview ? String(reviewReason).slice(0, 300) : '',
      title: fields.title || fields.subject || categoryLabel, fields,
      conversation: (conversation || []).map(({ role, text }) => ({ role, text })), turns,
      drawing: localDrawing, clientCreatedAt, createdAt: new Date().toISOString(),
    }
    return saveLocalDemoActivity(record)
  }
  requireUser(user)
  let image = null
  if (drawing?.blob) {
    if (!storage) throw Object.assign(new Error('그림 보관함이 설정되지 않았어요.'), { code: 'storage/no-default-bucket' })
    const storagePath = activityDrawingPath(user.uid, id, drawing.revision)
    const imageRef = ref(storage, storagePath)
    const upload = uploadBytesResumable(imageRef, drawing.blob, { contentType: 'image/png' })
    await new Promise((resolve, reject) => {
      upload.on('state_changed', snapshot => {
        const percent = snapshot.totalBytes ? Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100) : 0
        onProgress(`그림을 올리고 있어요… ${percent}%`)
      }, reject, resolve)
    })
    image = {
      downloadURL: await getDownloadURL(imageRef),
      storagePath,
      contentType: 'image/png',
      width: drawing.width,
      height: drawing.height,
    }
  }

  // Auth can change in another tab while the image is being uploaded.
  requireUser(user)
  onProgress('글과 대화를 저장하고 있어요…')
  const record = {
    schemaVersion: 1,
    ...userInfo(user),
    category,
    categoryLabel,
    ...(mode ? { mode } : {}),
    ...(type ? { type } : {}),
    ...(activityDate ? { activityDate } : {}),
    ...(category === 'poem' ? { needsReview: Boolean(needsReview), reviewReason: needsReview ? String(reviewReason).slice(0, 300) : '' } : {}),
    title: fields.title || fields.subject || categoryLabel,
    fields,
    conversation: conversation.map(({ role, text }) => ({ role, text })),
    turns,
    drawing: image,
    clientCreatedAt,
    createdAt: serverTimestamp(),
  }
  const activityRef = doc(db, 'studentActivities', id)
  const { saved, replacedPath } = await runTransaction(db, async transaction => {
    const previous = (await transaction.get(activityRef)).data()
    requireUser(user)
    if (editing && !previous) throw Object.assign(new Error('이미 삭제된 시예요. 시 목록을 다시 확인해 주세요.'), { code: 'poem/missing' })
    if (editing && previous?.pass === true) throw Object.assign(new Error('교사가 PASS를 해제한 뒤 이 시를 수정할 수 있어요.'), { code: 'poem/pass-locked' })
    const saved = { ...record }
    if (previous) {
      if (previous.uid !== user.uid) throw Object.assign(new Error('기록의 작성자를 확인할 수 없어요.'), { code: 'app/auth-required' })
      saved.createdAt = previous.createdAt
      const changedPoemText = editing && (record.title !== previous.title || fields.body !== previous.fields?.body)
      if (editing) {
        const previousFields = Object.fromEntries(Object.entries(previous.fields || {})
          .filter(([key]) => !['displayName', 'email', 'photoURL', 'name'].includes(key)))
        saved.fields = { ...previousFields, ...fields }
        saved.drawing = image || previous.drawing || null
        saved.conversation = previous.conversation || []
        saved.turns = previous.turns ?? turns
      }
      // A retry must keep any review that was saved after the original submission.
      for (const key of ['needsReview', 'reviewReason', 'reviewedBy', 'reviewedAt']) {
        if (changedPoemText && record.needsReview && (key === 'needsReview' || key === 'reviewReason')) continue
        if (Object.hasOwn(previous, key)) saved[key] = previous[key]
        else delete saved[key]
      }
    }
    transaction.set(activityRef, saved)
    return { saved, replacedPath: image && previous?.drawing ? ownedActivityDrawingPath(previous.drawing, user.uid, id) : '' }
  })
  if (replacedPath && replacedPath !== image.storagePath && auth.currentUser?.uid === user.uid) {
    await deleteObject(ref(storage, replacedPath)).catch(() => {})
  }
  return { ...saved, id }
}

export async function saveWageEntry({ id, user, fields, clientCreatedAt }) {
  requireUser(user)
  const record = {
    schemaVersion: 1,
    ...userInfo(user),
    week: Number(fields.week),
    date: fields.date,
    activity: fields.activity.trim(),
    amount: Number(fields.amount),
    unit: fields.unit,
    reflection: fields.reflection.trim(),
    clientCreatedAt,
    createdAt: serverTimestamp(),
  }
  if (!Number.isInteger(record.week) || record.week < 1 || record.week > 52
    || !Number.isFinite(record.amount) || record.amount < 0 || !record.activity || !record.date
    || !['won', 'points'].includes(record.unit)) {
    throw Object.assign(new Error('주차, 날짜, 활동과 금액을 확인해 주세요.'), { code: 'app/invalid-wage' })
  }
  await setDoc(doc(db, 'wageEntries', id), record)
  return { ...record, id }
}

export function watchWageEntries(user, onRecords, onError) {
  if (isLocalDemoUser(user)) { onRecords([], false); return () => {} }
  requireUser(user)
  const ownRecords = query(collection(db, 'wageEntries'), where('uid', '==', user.uid))
  return onSnapshot(ownRecords, { includeMetadataChanges: true }, snapshot => {
    // Only present acknowledged writes as saved records.
    const records = snapshot.docs
      .filter(item => !item.metadata.hasPendingWrites)
      .map(item => ({ ...item.data(), id: item.id }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.clientCreatedAt.localeCompare(a.clientCreatedAt))
    onRecords(records, snapshot.metadata.fromCache)
  }, onError)
}

export function watchMyActivities(user, onRecords, onError) {
  if (isLocalDemoUser(user)) { onRecords(getLocalDemoActivities(), false); return () => {} }
  requireUser(user)
  const ownRecords = query(collection(db, 'studentActivities'), where('uid', '==', user.uid))
  return onSnapshot(ownRecords, { includeMetadataChanges: true }, snapshot => {
    const records = snapshot.docs.filter(item => !item.metadata.hasPendingWrites)
      .map(item => ({ ...item.data(), id: item.id }))
      .sort((a, b) => (b.activityDate || '').localeCompare(a.activityDate || '')
        || new Date(b.createdAt?.toDate?.() || b.clientCreatedAt).getTime() - new Date(a.createdAt?.toDate?.() || a.clientCreatedAt).getTime())
    onRecords(records, snapshot.metadata.fromCache)
  }, onError)
}

export function watchMyBadge(user, onBadge, onError) {
  if (isLocalDemoUser(user)) { onBadge(null); return () => {} }
  requireUser(user)
  if (isDemoUser(user)) {
    onBadge(null)
    return () => {}
  }
  return onSnapshot(doc(db, 'badges', user.uid), snapshot => {
    onBadge(snapshot.exists() && snapshot.data().hasBadge ? snapshot.data() : null)
  }, onError)
}

export function watchClassBadgeBoard(user, onEntries, onError) {
  requireUser(user)
  if (isDemoUser(user)) throw Object.assign(new Error('뱃지 게시판은 일반 학생 계정으로 이용할 수 있어요.'), { code: 'app/demo-account' })
  let directory = []
  let badges = []
  let directoryReady = false
  let badgesReady = false
  let active = true
  let failed = false
  const reportError = error => {
    if (!active) return
    failed = true
    onError?.(error)
  }
  const publish = () => {
    if (!active || failed || !directoryReady || !badgesReady) return
    const entries = new Map(directory.map(item => [item.uid, item]))
    for (const badge of badges) {
      if (!entries.has(badge.uid)) entries.set(badge.uid, { uid: badge.uid })
      entries.get(badge.uid).badgeData = badge
    }
    onEntries([...entries.values()].map(item => ({
      ...item,
      badgeIds: studentBadgeIds(item.badgeData),
    })))
  }
  const stopDirectory = onSnapshot(classRoster(), snapshot => {
    directory = snapshot.docs.map(item => ({ uid: item.id, studentNumber: item.data().studentNumber }))
    directoryReady = true
    publish()
  }, reportError)
  const stopBadges = onSnapshot(collection(db, 'badges'), snapshot => {
    badges = snapshot.docs.map(item => ({ uid: item.id, ...item.data() }))
    badgesReady = true
    publish()
  }, reportError)
  return () => {
    active = false
    stopDirectory()
    stopBadges()
  }
}

export function firebaseErrorMessage(error) {
  switch (error?.code) {
    case 'app/not-configured': return 'Firebase 설정을 확인해 주세요.'
    case 'app/auth-required':
    case 'unauthenticated':
    case 'storage/unauthenticated': return '로그인이 만료되었어요. 처음 화면에서 다시 로그인해 주세요.'
    case 'permission-denied': return '기록을 저장하거나 읽을 권한이 없어요. 선생님께 Firestore 보안 규칙 확인을 부탁해 주세요.'
    case 'storage/unauthorized': return '그림을 올릴 권한이 없어요. 선생님께 Storage 보안 규칙 확인을 부탁해 주세요.'
    case 'storage/no-default-bucket':
    case 'storage/bucket-not-found':
    case 'storage/project-not-found': return '그림 보관함을 찾지 못했어요. Firebase Storage 설정을 확인해 주세요.'
    case 'unavailable':
    case 'deadline-exceeded':
    case 'storage/retry-limit-exceeded': return '연결이 원활하지 않아요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
    case 'resource-exhausted':
    case 'storage/quota-exceeded': return 'Firebase 사용 한도에 도달했어요. 선생님께 알려 주세요.'
    case 'app/demo-account':
    case 'poem/missing':
    case 'poem/pass-locked':
    case 'poem-rank/invalid':
    case 'app/invalid-wage': return error.message
    default: return '기록을 저장하거나 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  }
}
