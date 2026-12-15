import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { auth, db, isAdminUser } from './firebaseConfig.js'
import { assignPoemRank, isOriginalPoem, isPoemDocumentId, poemRankSlots, readPoemRankings } from './poemRankings.js'
import { getLocalDemoPoemRanks, isLocalDemoUser, saveLocalDemoPoemRanks, getLocalDemoActivities } from './localDemo.js'

function requireSession(user, admin = false) {
  if (!db || !user?.uid || auth?.currentUser?.uid !== user.uid || (admin && !isAdminUser(auth.currentUser))) {
    throw Object.assign(new Error('현재 로그인한 계정을 확인해 주세요.'), { code: 'app/auth-required' })
  }
}

export function watchMyPoemRankings(user, onRankings, onError) {
  if (isLocalDemoUser(user)) { onRankings(getLocalDemoPoemRanks() || readPoemRankings(null)); return () => {} }
  requireSession(user)
  return onSnapshot(doc(db, 'poemRankings', user.uid), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.hasPendingWrites && auth.currentUser?.uid === user.uid) onRankings(readPoemRankings(snapshot.data()))
  }, onError)
}

export function watchClassPoemRankings(user, onRankings, onError) {
  requireSession(user, true)
  return onSnapshot(collection(db, 'poemRankings'), { includeMetadataChanges: true }, snapshot => {
    if (!isAdminUser(auth.currentUser) || auth.currentUser.uid !== user.uid) return
    onRankings(new Map(snapshot.docs.filter(item => !item.metadata.hasPendingWrites)
      .map(item => [item.id, readPoemRankings(item.data())])))
  }, onError)
}

export async function setPoemRank(user, poemId, rank) {
  if (isLocalDemoUser(user)) {
    const activities = getLocalDemoActivities()
    if (!activities.some(record => record.id === poemId && isOriginalPoem(record))) throw Object.assign(new Error('이 계정에 저장한 시에만 순위를 매길 수 있어요.'), { code: 'poem-rank/invalid' })
    const current = getLocalDemoPoemRanks() || readPoemRankings(null)
    const next = assignPoemRank(current, poemId, rank)
    saveLocalDemoPoemRanks(next)
    return next
  }
  requireSession(user)
  if (!isPoemDocumentId(poemId) || ![1, 2, 3, null].includes(rank)) {
    throw Object.assign(new Error('시와 순위를 다시 골라 주세요.'), { code: 'poem-rank/invalid' })
  }
  const rankingRef = doc(db, 'poemRankings', user.uid)
  return runTransaction(db, async transaction => {
    const current = readPoemRankings((await transaction.get(rankingRef)).data())
    const ids = new Set([poemId, ...Object.values(current).filter(Boolean).map(entry => entry.poemId)])
    const owned = new Set()
    const poems = await Promise.all([...ids].map(id => transaction.get(doc(db, 'studentActivities', id))))
    for (const poem of poems) {
      const record = poem.data()
      if (record?.uid === user.uid && isOriginalPoem(record)) owned.add(poem.id)
    }
    requireSession(user)
    if (rank !== null && !owned.has(poemId)) {
      throw Object.assign(new Error('내가 지은 시에만 순위를 매길 수 있어요.'), { code: 'poem-rank/invalid' })
    }
    for (const slot of poemRankSlots) {
      if (!owned.has(current[slot]?.poemId)) current[slot] = null
    }
    const next = assignPoemRank(current, poemId, rank)
    transaction.set(rankingRef, { ...next, updatedAt: serverTimestamp() })
    return next
  })
}
