import { collection, onSnapshot, orderBy, query } from 'firebase/firestore'
import { auth, db } from './firebaseConfig.js'
import { getLocalDemoAnthology, isLocalDemoUser } from './localDemo.js'

function requireUser(user) {
  if (!db || !user?.uid || auth?.currentUser?.uid !== user.uid) {
    throw Object.assign(new Error('로그인한 뒤 우리 반 시집을 읽어 주세요.'), { code: 'anthology/auth-required' })
  }
}

export function watchClassAnthology(user, onPoems, onError) {
  if (isLocalDemoUser(user)) { onPoems(getLocalDemoAnthology()); return () => {} }
  requireUser(user)
  const poems = query(collection(db, 'classAnthology'), orderBy('createdAt', 'asc'))
  return onSnapshot(poems, { includeMetadataChanges: true }, snapshot => {
    if (auth.currentUser?.uid !== user.uid) return
    onPoems(snapshot.docs.filter(item => !item.metadata.hasPendingWrites).map(item => ({ id: item.id, ...item.data() })))
  }, onError)
}
