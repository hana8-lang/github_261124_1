import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'
import { studentBadgeIds } from '../src/badges.js'
import { DEMO_LABEL } from '../src/accountIdentity.js'
import * as activityDrawing from '../src/activityDrawing.js'

const source = await readFile(new URL('../src/studentRepository.js', import.meta.url), 'utf8')
const user = { uid: 'student-a', email: 'student@example.test', displayName: 'Student', photoURL: null, accessToken: 'never-save-this' }
const activity = {
  id: 'draft-1', user, category: 'diary', categoryLabel: 'Diary',
  fields: { title: 'A good day', body: 'I learned something.' },
  conversation: [{ role: 'user', text: 'Hello', apiKey: 'never-save-this' }], turns: 3,
  clientCreatedAt: '2026-11-24T01:00:00Z',
}

async function repository({ uploadError, writeError, urlError, afterUpload, withStorage = true, stored = {} } = {}) {
  const calls = []
  const config = { auth: { currentUser: user }, db: {}, isDemoUser: value => value?.isAnonymous || value?.uid === 'sn-fixture', storage: withStorage ? {} : null }
  const firestore = {
    collection: (_db, name) => name,
    doc: (_db, name, id) => `${name}/${id}`,
    getDoc: async path => ({ data: () => stored[path] }),
    getDocs: async () => ({ docs: [] }),
    serverTimestamp: () => 'SERVER_TIMESTAMP',
    setDoc: async (path, data) => { calls.push({ type: 'write', path, data }); if (writeError) throw writeError },
    runTransaction: async (_, run) => {
      const writes = []
      const result = await run({ get: firestore.getDoc, set: (...args) => writes.push(args) })
      for (const args of writes) await firestore.setDoc(...args)
      return result
    },
    where: (...args) => args,
    query: (...args) => args,
    onSnapshot: (query, options, next, error) => {
      const listener = typeof options === 'function' ? { next: options, error: next } : { options, next, error }
      calls.push({ type: 'listen', query, ...listener })
      return () => calls.push({ type: 'unsubscribe' })
    },
  }
  const storage = {
    ref: (_storage, path) => path,
    uploadBytesResumable: (path, blob, metadata) => {
      calls.push({ type: 'upload', path, blob, metadata })
      return { on: (_event, progress, error, complete) => {
        if (uploadError) return error(uploadError)
        progress({ bytesTransferred: 5, totalBytes: 10 })
        afterUpload?.(config)
        complete()
      } }
    },
    deleteObject: async path => { calls.push({ type: 'delete-image', path }) },
    getDownloadURL: async path => {
      calls.push({ type: 'url', path })
      if (urlError) throw urlError
      return 'https://example.test/drawing.png'
    },
  }
  const dependencies = {
    'firebase/firestore': firestore, 'firebase/storage': storage, './firebaseConfig.js': config,
    './badges.js': { studentBadgeIds }, './accountIdentity.js': { DEMO_LABEL }, './activityDrawing.js': activityDrawing,
  }
  const module = new SourceTextModule(source)
  await module.link(name => new SyntheticModule(Object.keys(dependencies[name]), function () {
    Object.entries(dependencies[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return { api: module.namespace, calls, config }
}

test('class board combines directory entries and badges until the board stops watching', async () => {
  const { api, calls } = await repository()
  const updates = []
  const errors = []
  const stop = api.watchClassBadgeBoard(user, entries => updates.push(entries), error => errors.push(error))
  const [directory, badges] = calls
  assert.deepEqual([directory.query, badges.query], [['classDirectory', ['publicRoster', '==', true]], 'badges'])
  directory.next({ docs: [{ id: user.uid, data: () => ({ displayName: '학생', studentNumber: 1 }) }] })
  assert.deepEqual(updates, [])
  badges.next({ docs: [{ id: user.uid, data: () => ({ badgeIds: ['heart-poet'] }) }] })
  assert.equal(updates[0][0].studentNumber, 1)
  assert.deepEqual(updates[0][0].badgeIds, ['seedling-poet', 'heart-poet'])
  stop()
  badges.error(new Error('A late snapshot error'))
  assert.deepEqual(errors, [])
  assert.equal(calls.filter(call => call.type === 'unsubscribe').length, 2)
})

test('activity uploads PNG before writing its URL, contents and user snapshot', async () => {
  const { api, calls } = await repository()
  const progress = []
  const blob = new Blob(['image'], { type: 'image/png' })
  const record = await api.saveActivity({ ...activity, drawing: { blob, width: 1000, height: 600 }, onProgress: text => progress.push(text) })
  assert.deepEqual(calls.map(call => call.type), ['upload', 'url', 'write'])
  assert.equal(calls[0].path, 'students/student-a/activities/draft-1/drawing.png')
  assert.equal(calls[0].metadata.contentType, 'image/png')
  assert.equal(calls[2].path, 'studentActivities/draft-1')
  assert.equal(record.drawing.downloadURL, 'https://example.test/drawing.png')
  assert.equal(record.drawing.width, 1000)
  assert.equal(record.createdAt, 'SERVER_TIMESTAMP')
  assert.equal(record.uid, user.uid)
  assert.equal(Object.hasOwn(record, 'email'), false)
  assert.equal(Object.hasOwn(record, 'displayName'), false)
  assert.equal(Object.hasOwn(record, 'isDemo'), false)
  assert.deepEqual(record.fields, activity.fields)
  assert.deepEqual(record.conversation, [{ role: 'user', text: 'Hello' }])
  assert.equal(JSON.stringify(record).includes('never-save-this'), false)
  assert.equal(progress.length, 2)
})

test('activity without a drawing saves text without a Storage request', async () => {
  const { api, calls } = await repository()
  const record = await api.saveActivity(activity)
  assert.deepEqual(calls.map(call => call.type), ['write'])
  assert.equal(record.drawing, null)
})

test('poem text, date, and conversation can be saved when drawing storage is unavailable', async () => {
  const { api, calls } = await repository({ withStorage: false })
  const poem = {
    ...activity, category: 'poem', categoryLabel: '시모음', mode: 'creation', type: 'original',
    activityDate: '2026-12-08',
    fields: { title: '창문', body: '  첫 행\n둘째 행\n\n  둘째 연', senseVisible: '노란 불빛' },
  }
  await assert.rejects(api.saveActivity({ ...poem, drawing: { blob: new Blob(), width: 1, height: 1 } }), {
    code: 'storage/no-default-bucket',
  })
  assert.equal(calls.length, 0)

  const record = await api.saveActivity(poem)
  assert.deepEqual(calls.map(call => [call.type, call.path]), [['write', 'studentActivities/draft-1']])
  assert.deepEqual(record.fields, poem.fields)
  assert.deepEqual(record.conversation, [{ role: 'user', text: 'Hello' }])
  assert.equal(record.uid, user.uid)
  assert.equal(record.activityDate, poem.activityDate)
  assert.equal(record.mode, 'creation')
  assert.equal(record.drawing, null)
})

test('anonymous presentation accounts save marked records and skip class resources', async () => {
  const { api, calls, config } = await repository()
  const demo = { uid: 'demo-visitor', isAnonymous: true }
  config.auth.currentUser = demo
  await api.ensureStudentProfile(demo)
  await assert.rejects(api.saveStudentNumber(demo, 1), { code: 'app/demo-account' })
  let badge
  api.watchMyBadge(demo, value => { badge = value })()
  assert.equal(badge, null)
  assert.equal(calls.length, 0)

  const poem = await api.saveActivity({ ...activity, user: demo, category: 'poem', categoryLabel: '시모음' })
  const wage = await api.saveWageEntry({ id: 'demo-wage', user: demo, clientCreatedAt: activity.clientCreatedAt,
    fields: { week: '1', date: '2026-12-08', activity: '체험', amount: '1', unit: 'points', reflection: '' } })
  for (const record of [poem, wage]) {
    assert.equal(record.uid, demo.uid)
    assert.equal(record.testId, 'sn')
    assert.equal(record.isDemo, true)
    assert.equal(Object.hasOwn(record, 'email'), false)
  }
  assert.deepEqual(calls.map(call => call.path), ['studentActivities/draft-1', 'wageEntries/demo-wage'])
})

test('profile refresh removes legacy contact details and preserves the saved attendance number', async () => {
  const path = 'users/student-a'
  const { api, calls } = await repository({ stored: { [path]: { studentNumber: 3, email: 'old@example.test', displayName: 'Old student' } } })
  await api.ensureStudentProfile(user)
  assert.deepEqual(calls.map(call => call.data), [
    { uid: user.uid, studentNumber: 3, lastLoginAt: 'SERVER_TIMESTAMP' },
    { uid: user.uid, studentNumber: 3, publicRoster: true, updatedAt: 'SERVER_TIMESTAMP' },
  ])
})

test('a retry preserves an already completed teacher review while keeping prompts in the private record', async () => {
  const previous = { uid: user.uid, needsReview: false, reviewReason: '', reviewedBy: 'teacher', reviewedAt: 'REVIEWED', createdAt: 'CREATED' }
  const { api } = await repository({ stored: { 'studentActivities/draft-1': previous } })
  const result = await api.saveActivity({ ...activity, category: 'poem', needsReview: true, reviewReason: 'Submitted warning' })
  for (const [key, val] of Object.entries(previous)) assert.equal(result[key], val)
  assert.deepEqual(result.conversation, [{ role: 'user', text: 'Hello' }])
})

test('upload or URL failure prevents a partial Firestore record', async () => {
  for (const options of [{ uploadError: new Error('upload') }, { urlError: new Error('url') }]) {
    const { api, calls } = await repository(options)
    await assert.rejects(api.saveActivity({ ...activity, drawing: { blob: new Blob(), width: 1, height: 1 } }))
    assert.equal(calls.some(call => call.type === 'write'), false)
  }
})

test('a failed write can be retried using the same document and image path', async () => {
  const failure = await repository({ writeError: new Error('permission denied') })
  const retry = await repository()
  const draft = { ...activity, drawing: { blob: new Blob(), width: 1, height: 1 } }
  await assert.rejects(failure.api.saveActivity(draft))
  await retry.api.saveActivity(draft)
  assert.equal(failure.calls.find(c => c.type === 'write').path, retry.calls.find(c => c.type === 'write').path)
  assert.equal(failure.calls.find(c => c.type === 'upload').path, retry.calls.find(c => c.type === 'upload').path)
})

test('signed-out users and account changes during upload cannot commit records', async () => {
  const signedOut = await repository()
  signedOut.config.auth.currentUser = null
  await assert.rejects(signedOut.api.saveActivity(activity), { code: 'app/auth-required' })
  assert.equal(signedOut.calls.length, 0)
  const changed = await repository({ afterUpload: config => { config.auth.currentUser = { uid: 'student-b' } } })
  await assert.rejects(changed.api.saveActivity({ ...activity, drawing: { blob: new Blob(), width: 1, height: 1 } }), { code: 'app/auth-required' })
  assert.equal(changed.calls.some(call => call.type === 'write'), false)
})

test('wage record stores typed fields and the signed-in identity', async () => {
  const { api, calls } = await repository()
  const record = await api.saveWageEntry({ id: 'wage-1', user, clientCreatedAt: activity.clientCreatedAt, fields: { week: '3', date: '2026-11-24', activity: ' Plant care ', amount: '500', unit: 'points', reflection: ' Happy ' } })
  assert.equal(calls[0].path, 'wageEntries/wage-1')
  assert.equal(record.week, 3)
  assert.equal(record.amount, 500)
  assert.equal(record.activity, 'Plant care')
  assert.equal(record.reflection, 'Happy')
  assert.equal(record.uid, user.uid)
})

test('invalid wage fields are rejected without a database write', async () => {
  const { api, calls } = await repository()
  const fields = { week: '1', date: '2026-11-24', activity: 'Plant care', amount: '1', unit: 'won', reflection: '' }
  for (const invalid of [{ week: '0' }, { amount: '-1' }, { amount: 'NaN' }, { activity: ' ' }, { unit: 'other' }]) {
    await assert.rejects(api.saveWageEntry({ id: 'wage-1', user, fields: { ...fields, ...invalid } }), { code: 'app/invalid-wage' })
  }
  assert.equal(calls.length, 0)
})

test('wage listener scopes by uid, sorts records and excludes pending writes', async () => {
  const { api, calls } = await repository()
  let result
  let cache
  const unsubscribe = api.watchWageEntries(user, (records, fromCache) => { result = records; cache = fromCache }, () => {})
  const listener = calls[0]
  assert.deepEqual(listener.query, ['wageEntries', ['uid', '==', user.uid]])
  assert.equal(listener.options.includeMetadataChanges, true)
  const item = (id, date, pending = false) => ({ id, metadata: { hasPendingWrites: pending }, data: () => ({ date, clientCreatedAt: date }) })
  listener.next({ docs: [item('old', '2026-11-22'), item('pending', '2026-11-25', true), item('new', '2026-11-24')], metadata: { fromCache: false } })
  assert.deepEqual(result.map(record => record.id), ['new', 'old'])
  assert.equal(cache, false)
  unsubscribe()
  assert.equal(calls.at(-1).type, 'unsubscribe')
})
