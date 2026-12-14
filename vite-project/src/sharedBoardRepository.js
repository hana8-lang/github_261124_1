import { collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore'
import { auth, db, isAdminUser, isDemoUser } from './firebaseConfig.js'
import { DEMO_LABEL } from './accountIdentity.js'

const collectionName = 'sharedBoardPosts'
export const sharedPostLimit = 1000

function requireUser(user) {
  if (!db || !user?.uid || auth?.currentUser?.uid !== user.uid) {
    throw Object.assign(new Error('로그인한 뒤 나눔 게시판을 이용해 주세요.'), { code: 'board/sign-in' })
  }
}

export function canManageSharedPost(user, post) {
  return Boolean(user?.uid && post && (post.uid === user.uid || isAdminUser(user)))
}

function requirePostAccess(user, post) {
  requireUser(user)
  if (!canManageSharedPost(auth.currentUser, post)) {
    throw Object.assign(new Error('글을 쓴 학생과 선생님이 이 글을 관리할 수 있어요.'), { code: 'board/forbidden' })
  }
}

function postBody(value) {
  const body = String(value || '').trim()
  const check = body.normalize('NFKC')
  if (!body || body.length > sharedPostLimit) {
    throw Object.assign(new Error('나눌 글을 1,000자 이내로 적어 주세요.'), { code: 'board/invalid' })
  }
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(check) || /01[016789][ .-]?[0-9]{3,4}[ .-]?[0-9]{4}/.test(check)) {
    throw Object.assign(new Error('이메일과 전화번호를 지운 뒤 글을 올려 주세요.'), { code: 'board/invalid' })
  }
  return body
}

export function watchSharedPosts(user, onPosts, onError) {
  requireUser(user)
  const recent = query(collection(db, collectionName), orderBy('createdAt', 'desc'))
  return onSnapshot(recent, { includeMetadataChanges: true }, snapshot => {
    if (auth.currentUser?.uid !== user.uid) return
    onPosts(snapshot.docs.filter(item => !item.metadata.hasPendingWrites).map(item => {
      const { uid, body, isDemo, createdAt } = item.data()
      return { id: item.id, uid, body, isDemo, createdAt }
    }))
  }, onError)
}

export async function saveSharedPost(user, id, value, { editing = false } = {}) {
  requireUser(user)
  const body = postBody(value)
  const post = doc(db, collectionName, id)
  await runTransaction(db, async transaction => {
    const current = (await transaction.get(post)).data()
    requireUser(user)
    if (current) {
      requirePostAccess(user, current)
      transaction.update(post, { body, updatedAt: serverTimestamp() })
      return
    }
    if (editing) throw Object.assign(new Error('이미 지워진 글이에요.'), { code: 'board/missing' })
    transaction.set(post, {
      uid: user.uid, body, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...(isDemoUser(auth.currentUser) ? { isDemo: true, testId: DEMO_LABEL } : {}),
    })
  })
}

export async function deleteSharedPost(user, id) {
  requireUser(user)
  const post = doc(db, collectionName, id)
  await runTransaction(db, async transaction => {
    const current = (await transaction.get(post)).data()
    requireUser(user)
    if (!current) return
    requirePostAccess(user, current)
    transaction.delete(post)
  })
}

export function sharedBoardErrorMessage(error) {
  if (['board/sign-in', 'board/forbidden', 'board/invalid', 'board/missing'].includes(error?.code)) return error.message
  if (error?.code === 'permission-denied') return '이 글에 접근할 권한을 확인할 수 없어요.'
  return '나눔 게시판에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
