import { collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'
import { auth, db, storage } from './firebaseConfig.js'

function requireUser(user) {
  if (!db || !storage) throw Object.assign(new Error('Firebase 설정을 확인해 주세요.'), { code: 'app/not-configured' })
  if (!user?.uid || auth?.currentUser?.uid !== user.uid) {
    throw Object.assign(new Error('로그인을 다시 확인해 주세요.'), { code: 'app/auth-required' })
  }
}

function userInfo(user) {
  return {
    uid: user.uid,
    email: user.email || null,
    displayName: user.displayName || null,
    photoURL: user.photoURL || null,
  }
}

export const CLASS_ATTENDANCE_NUMBERS = [...Array.from({ length: 14 }, (_, index) => index + 1), ...Array.from({ length: 11 }, (_, index) => index + 51)]

function isClassAttendanceNumber(value) {
  return Number.isInteger(value) && CLASS_ATTENDANCE_NUMBERS.includes(value)
}

export async function getMyStudentNumber(user) {
  requireUser(user)
  const [profile, directory] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'classDirectory', user.uid)),
  ])
  const value = profile.data()?.studentNumber ?? directory.data()?.studentNumber
  return isClassAttendanceNumber(value) ? value : null
}

export async function ensureStudentProfile(user) {
  requireUser(user)
  const userRef = doc(db, 'users', user.uid)
  const directoryRef = doc(db, 'classDirectory', user.uid)
  const [profileSnapshot, directorySnapshot] = await Promise.all([getDoc(userRef), getDoc(directoryRef)])
  const savedNumber = profileSnapshot.data()?.studentNumber ?? directorySnapshot.data()?.studentNumber
  const studentNumber = isClassAttendanceNumber(savedNumber) ? savedNumber : null
  const displayName = user.displayName || '학생'
  const profile = {
    uid: user.uid,
    displayName: user.displayName || user.email || '학생',
    email: user.email || null,
    photoURL: user.photoURL || null,
    lastLoginAt: serverTimestamp(),
    ...(studentNumber ? { studentNumber } : {}),
  }
  const directory = {
    uid: user.uid,
    displayName,
    updatedAt: serverTimestamp(),
    ...(studentNumber ? { studentNumber } : {}),
  }
  const batch = writeBatch(db)
  batch.set(userRef, profile, { merge: true })
  batch.set(directoryRef, directory, { merge: true })
  await batch.commit()
}

export async function saveStudentNumber(user, studentNumber) {
  requireUser(user)
  if (!isClassAttendanceNumber(studentNumber)) {
    throw Object.assign(new Error('1~14번 또는 51~61번 중에서 선택해 주세요.'), { code: 'app/invalid-student-number' })
  }

  const userRef = doc(db, 'users', user.uid)
  const directoryRef = doc(db, 'classDirectory', user.uid)
  const [profileSnapshot, directorySnapshot] = await Promise.all([getDoc(userRef), getDoc(directoryRef)])
  const savedNumber = profileSnapshot.data()?.studentNumber ?? directorySnapshot.data()?.studentNumber
  if (isClassAttendanceNumber(savedNumber)) {
    if (savedNumber !== studentNumber) throw Object.assign(new Error('출석번호는 한 번 등록하면 바꿀 수 없어요. 수정이 필요하면 선생님께 말씀해 주세요.'), { code: 'app/student-number-already-set' })
    if (!isClassAttendanceNumber(profileSnapshot.data()?.studentNumber)) {
      const batch = writeBatch(db)
      batch.set(userRef, {
        uid: user.uid,
        displayName: user.displayName || user.email || '학생',
        email: user.email || null,
        photoURL: user.photoURL || null,
        lastLoginAt: serverTimestamp(),
        studentNumber: savedNumber,
      }, { merge: true })
      await batch.commit()
    }
    return savedNumber
  }

  const duplicates = await getDocs(query(collection(db, 'classDirectory'), where('studentNumber', '==', studentNumber)))
  if (duplicates.docs.some(item => item.id !== user.uid)) {
    throw Object.assign(new Error('이미 등록된 번호예요. 본인의 출석번호를 다시 확인해 주세요.'), { code: 'app/student-number-in-use' })
  }

  const displayName = user.displayName || '학생'
  const batch = writeBatch(db)
  batch.set(userRef, {
    uid: user.uid,
    displayName: user.displayName || user.email || '학생',
    email: user.email || null,
    photoURL: user.photoURL || null,
    lastLoginAt: serverTimestamp(),
    studentNumber,
  }, { merge: true })
  batch.set(directoryRef, { uid: user.uid, displayName, studentNumber, updatedAt: serverTimestamp() }, { merge: true })
  await batch.commit()
  return studentNumber
}

export async function saveActivity({ id, user, category, categoryLabel, mode = '', type = '', activityDate = '', needsReview = false, reviewReason = '', fields, conversation, turns, drawing, clientCreatedAt, onProgress = () => {} }) {
  requireUser(user)
  let image = null
  if (drawing?.blob) {
    const storagePath = `students/${user.uid}/activities/${id}/drawing.png`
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
  // Reuse the draft's ID if a failed submission is retried.
  await setDoc(doc(db, 'studentActivities', id), record)
  return { ...record, id }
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
  requireUser(user)
  return onSnapshot(doc(db, 'badges', user.uid), snapshot => {
    onBadge(snapshot.exists() && snapshot.data().hasBadge ? snapshot.data() : null)
  }, onError)
}

export function watchClassBadgeBoard(user, onEntries, onError) {
  requireUser(user)
  let directory = []
  let badges = []
  let directoryReady = false
  let badgesReady = false
  let active = true
  let failed = false
  const reportError = error => {
    failed = true
    onError?.(error)
  }
  const publish = () => {
    if (!active || failed || !directoryReady || !badgesReady) return
    const entries = new Map(directory.map(item => [item.uid, item]))
    for (const badge of badges) {
      if (!entries.has(badge.uid)) entries.set(badge.uid, { uid: badge.uid, displayName: '이름 미등록' })
      entries.get(badge.uid).badgeData = badge
    }
    onEntries([...entries.values()].map(item => ({
      ...item,
      badgeIds: studentBadgeIds(item.badgeData),
    })))
  }
  const stopDirectory = onSnapshot(collection(db, 'classDirectory'), snapshot => {
    directory = snapshot.docs.map(item => ({ uid: item.id, ...item.data() }))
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
    case 'storage/bucket-not-found':
    case 'storage/project-not-found': return '그림 보관함을 찾지 못했어요. Firebase Storage 설정을 확인해 주세요.'
    case 'unavailable':
    case 'deadline-exceeded':
    case 'storage/retry-limit-exceeded': return '연결이 원활하지 않아요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
    case 'resource-exhausted':
    case 'storage/quota-exceeded': return 'Firebase 사용 한도에 도달했어요. 선생님께 알려 주세요.'
    case 'app/invalid-wage': return error.message
    default: return '기록을 저장하거나 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  }
}
