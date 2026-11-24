import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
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

export async function saveActivity({ id, user, category, categoryLabel, fields, conversation, turns, drawing, clientCreatedAt, onProgress = () => {} }) {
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
