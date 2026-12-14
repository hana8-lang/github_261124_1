import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'
import * as badges from '../src/badges.js'
import * as identity from '../src/accountIdentity.js'
import * as activityDrawing from '../src/activityDrawing.js'
import * as poemRankings from '../src/poemRankings.js'

const source = await readFile(new URL('../src/teacherRepository.js', import.meta.url), 'utf8')
const teacher = { uid: 'teacher-admin' }
const student = { uid: 'student-a' }
const currentRecord = { uid: student.uid, category: 'diary', fields: { title: 'Today' }, drawing: { storagePath: 'students/student-a/activities/activity-1/drawing.png' } }
const card = { collectionName: 'studentActivities', id: 'activity-1', drawing: { storagePath: 'untrusted-card-path' } }

async function repository({ current = currentRecord, imageError, documentError, afterImage, signedIn = teacher, exists = true, withStorage = true } = {}) {
  const calls = []
  const listeners = []
  const config = {
    auth: { currentUser: signedIn }, db: {}, storage: withStorage ? {} : null,
    isAdminUser: user => user?.uid === teacher.uid, isDemoUser: user => Boolean(user?.isAnonymous),
  }
  const dependencies = {
    './firebaseConfig.js': config,
    './badges.js': badges,
    './accountIdentity.js': identity,
    './activityDrawing.js': activityDrawing,
    './poemRankings.js': poemRankings,
    'firebase/firestore': {
      collection: (_db, name) => name,
      doc: (_db, name, id) => `${name}/${id}`,
      getDocFromServer: async path => { calls.push(['read', path]); return { exists: () => exists, data: () => current } },
      getDocsFromServer: async () => ({ docs: [] }),
      runTransaction: async () => {},
      deleteDoc: async path => { calls.push(['document', path]); if (documentError) throw documentError },
      serverTimestamp: () => 'SERVER_TIMESTAMP',
      setDoc: async () => {},
      updateDoc: async () => {},
      onSnapshot: (name, options, next, error) => {
        listeners.push({ name, options, next, error })
        return () => calls.push(['unsubscribe', name])
      },
    },
    'firebase/storage': {
      ref: (_storage, path) => path,
      deleteObject: async path => {
        calls.push(['image', path])
        if (imageError) throw imageError
        afterImage?.(config)
      },
    },
  }
  const module = new SourceTextModule(source)
  await module.link(name => new SyntheticModule(Object.keys(dependencies[name]), function () {
    Object.entries(dependencies[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return { api: module.namespace, config, calls, listeners }
}

test('only the configured administrator can query or delete records', async () => {
  for (const signedIn of [null, student]) {
    const { api, calls, listeners } = await repository({ signedIn })
    assert.throws(() => api.watchTeacherRecords(signedIn, () => {}), { code: 'teacher/forbidden' })
    await assert.rejects(api.deleteTeacherRecord(signedIn, card), { code: 'teacher/forbidden' })
    assert.equal(calls.length + listeners.length, 0)
  }
  const wrongSession = await repository({ signedIn: student })
  await assert.rejects(wrongSession.api.deleteTeacherRecord(teacher, card), { code: 'teacher/forbidden' })
})

test('normalization uses Korean dates, wage activity dates, and trusted document keys', async () => {
  const { api } = await repository()
  const activity = api.normalizeRecord('studentActivities', 'real', { id: 'fake', collectionName: 'fake', category: 'diary', clientCreatedAt: '2026-11-23T16:00:00Z' })
  assert.equal(activity.dateKey, '2026-11-24')
  assert.equal(activity.key, 'studentActivities/real')
  const wage = api.normalizeRecord('wageEntries', 'w1', { category: 'diary', date: '2026-11-20', clientCreatedAt: '2026-11-24T01:00:00Z' })
  assert.equal(wage.category, 'wage')
  assert.equal(wage.dateKey, '2026-11-20')
  assert.equal(api.normalizeRecord('studentActivities', 'old', {}).dateKey, '')
})

test('date, category and student filters compose and sort newest first', async () => {
  const { api } = await repository()
  const records = [
    api.normalizeRecord('studentActivities', 'a', { uid: 'pupil-a', category: 'diary', displayName: 'Alice', email: 'Alice@School.test', clientCreatedAt: '2026-11-23T01:00:00Z' }),
    api.normalizeRecord('studentActivities', 'b', { uid: 'sn-fixture', isDemo: true, category: 'poem', clientCreatedAt: '2026-11-24T01:00:00Z' }),
    api.normalizeRecord('wageEntries', 'c', { uid: 'pupil-a', displayName: 'Alice', email: 'alice@school.test', date: '2026-11-24', clientCreatedAt: '2026-11-24T02:00:00Z' }),
  ]
  assert.equal(Object.hasOwn(records[0], 'displayName'), false)
  assert.equal(Object.hasOwn(records[0], 'email'), false)
  assert.deepEqual(api.filterTeacherRecords(records).map(r => r.id), ['c', 'b', 'a'])
  assert.deepEqual(api.filterTeacherRecords(records, { category: 'diary', student: '3번', studentNumbers: new Map([['pupil-a', 3]]), from: '2026-11-23', to: '2026-11-23' }).map(r => r.id), ['a'])
  assert.deepEqual(api.filterTeacherRecords(records, { student: 'sn' }).map(r => r.id), ['b'])
  assert.equal(api.filterTeacherRecords(records, { from: '2026-11-25' }).length, 0)
  assert.deepEqual(api.filterTeacherRecords(records, { category: 'wage' }).map(r => r.id), ['c'])
})

test('teacher listener combines both collections and clears failed or pending records', async () => {
  const { api, listeners, calls, config } = await repository()
  const updates = []
  const stop = api.watchTeacherRecords(teacher, update => updates.push(update))
  assert.deepEqual(listeners.map(listener => listener.name), ['studentActivities', 'wageEntries'])
  const item = (id, pending = false) => ({ id, metadata: { hasPendingWrites: pending }, data: () => ({ category: 'diary' }) })
  listeners[0].next({ docs: [item('saved'), item('pending', true)], metadata: { fromCache: false } })
  assert.equal(updates.at(-1).loading, true)
  assert.equal(updates.at(-1).records.length, 1)
  listeners[1].error({ code: 'permission-denied' })
  assert.equal(updates.at(-1).loading, false)
  assert.ok(updates.at(-1).errors.wageEntries)
  config.auth.currentUser = student
  const before = updates.length
  listeners[0].next({ docs: [item('private')], metadata: { fromCache: true } })
  assert.equal(updates.length, before)
  stop()
  assert.equal(calls.filter(call => call[0] === 'unsubscribe').length, 2)
})

test('deletion reads server record and removes its image before its document', async () => {
  const { api, calls } = await repository()
  await api.deleteTeacherRecord(teacher, card)
  assert.deepEqual(calls, [
    ['read', 'studentActivities/activity-1'],
    ['image', 'students/student-a/activities/activity-1/drawing.png'],
    ['document', 'studentActivities/activity-1'],
  ])
})

test('image deletion failure preserves the document', async () => {
  const { api, calls } = await repository({ imageError: { code: 'storage/unauthorized' } })
  await assert.rejects(api.deleteTeacherRecord(teacher, card), { code: 'storage/unauthorized' })
  assert.equal(calls.some(call => call[0] === 'document'), false)
})

test('missing images are tolerated on retry and partial failures are reported', async () => {
  const missing = await repository({ imageError: { code: 'storage/object-not-found' } })
  await missing.api.deleteTeacherRecord(teacher, card)
  assert.equal(missing.calls.at(-1)[0], 'document')
  const partial = await repository({ documentError: { code: 'permission-denied' } })
  await assert.rejects(partial.api.deleteTeacherRecord(teacher, card), { code: 'teacher/partial-delete' })
})

test('text-only activities and wage entries do not delete Storage objects', async () => {
  const text = await repository({ current: { ...currentRecord, drawing: null }, withStorage: false })
  text.api.watchTeacherRecords(teacher, () => {})
  assert.deepEqual(text.listeners.map(listener => listener.name), ['studentActivities', 'wageEntries'])
  await text.api.deleteTeacherRecord(teacher, card)
  assert.deepEqual(text.calls.map(call => call[0]), ['read', 'document'])
  const wage = await repository({ current: { uid: student.uid, drawing: currentRecord.drawing } })
  await wage.api.deleteTeacherRecord(teacher, { collectionName: 'wageEntries', id: 'w1' })
  assert.deepEqual(wage.calls.map(call => call[0]), ['read', 'document'])
})

test('unexpected image paths and collections cannot be deleted', async () => {
  const { api, calls } = await repository({ current: { ...currentRecord, drawing: { storagePath: 'unrelated/other.png' } } })
  await assert.rejects(api.deleteTeacherRecord(teacher, card), { code: 'teacher/invalid-image-path' })
  await assert.rejects(api.deleteTeacherRecord(teacher, { collectionName: 'users', id: 'x' }), { code: 'teacher/invalid-record' })
  assert.equal(calls.some(call => call[0] === 'document' || call[0] === 'image'), false)
})

test('removed records and account changes during deletion are handled safely', async () => {
  const removed = await repository({ exists: false })
  assert.equal((await removed.api.deleteTeacherRecord(teacher, card)).alreadyDeleted, true)
  assert.equal(removed.calls.length, 1)
  const changed = await repository({ afterImage: config => { config.auth.currentUser = student } })
  await assert.rejects(changed.api.deleteTeacherRecord(teacher, card), { code: 'teacher/forbidden' })
  assert.equal(changed.calls.some(call => call[0] === 'document'), false)
})
