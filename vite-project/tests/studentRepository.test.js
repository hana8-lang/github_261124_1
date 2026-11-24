import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'

const source = await readFile(new URL('../src/studentRepository.js', import.meta.url), 'utf8')
const user = { uid: 'student-a', email: 'student@example.test', displayName: 'Student', photoURL: null, accessToken: 'never-save-this' }
const activity = {
  id: 'draft-1', user, category: 'diary', categoryLabel: 'Diary',
  fields: { title: 'A good day', body: 'I learned something.' },
  conversation: [{ role: 'user', text: 'Hello', apiKey: 'never-save-this' }], turns: 3,
  clientCreatedAt: '2026-11-24T01:00:00Z',
}

async function repository({ uploadError, writeError, urlError, afterUpload } = {}) {
  const calls = []
  const config = { auth: { currentUser: user }, db: {}, storage: {} }
  const firestore = {
    collection: (_db, name) => name,
    doc: (_db, name, id) => `${name}/${id}`,
    serverTimestamp: () => 'SERVER_TIMESTAMP',
    setDoc: async (path, data) => { calls.push({ type: 'write', path, data }); if (writeError) throw writeError },
    where: (...args) => args,
    query: (...args) => args,
    onSnapshot: (query, options, next, error) => {
      calls.push({ type: 'listen', query, options, next, error })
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
    getDownloadURL: async path => {
      calls.push({ type: 'url', path })
      if (urlError) throw urlError
      return 'https://example.test/drawing.png'
    },
  }
  const dependencies = { 'firebase/firestore': firestore, 'firebase/storage': storage, './firebaseConfig.js': config }
  const module = new SourceTextModule(source)
  await module.link(name => new SyntheticModule(Object.keys(dependencies[name]), function () {
    Object.entries(dependencies[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return { api: module.namespace, calls, config }
}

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
  assert.equal(record.email, user.email)
  assert.equal(record.displayName, user.displayName)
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
