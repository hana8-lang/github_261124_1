import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'

const source = await readFile(new URL('../src/classFeatures.js', import.meta.url), 'utf8')
const defaults = { showRecentDiary: true, showBadgeBoard: true, showTestAccountLogin: false, enablePoemHelper: true }
const teacher = { uid: 'test-teacher' }

function snapshot(data, metadata = {}) {
  return { data: () => data, metadata }
}

async function repository(initial) {
  let stored = initial
  const calls = []
  const auth = { currentUser: teacher }
  const deps = {
    './firebaseConfig.js': { auth, db: {}, isAdminUser: user => user?.uid === teacher.uid && !user.isAnonymous },
    'firebase/firestore': {
      doc: (_db, collection, id) => `${collection}/${id}`,
      onSnapshot: (path, options, next) => {
        calls.push({ path, options, next })
        return () => calls.push('stop')
      },
      runTransaction: async (_, update) => update({
        get: async path => {
          calls.push({ read: path })
          return snapshot(stored)
        },
        set: (path, data) => {
          calls.push({ write: path })
          stored = data
        },
      }),
    },
  }
  const module = new SourceTextModule(source)
  await module.link(name => new SyntheticModule(Object.keys(deps[name]), function () {
    Object.entries(deps[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return { api: module.namespace, auth, calls }
}

test('a confirmed missing document supplies safe defaults and a partial document keeps valid settings', async () => {
  const { api, calls } = await repository()
  const updates = []
  const stop = api.watchClassFeatures(value => updates.push(value))
  const [{ path, options, next }] = calls
  assert.equal(path, 'settings/classFeatures')
  assert.equal(options.includeMetadataChanges, true)
  next(snapshot({ showTestAccountLogin: true }, { fromCache: true }))
  next(snapshot({ showTestAccountLogin: true }, { hasPendingWrites: true }))
  assert.deepEqual(updates, [])
  next(snapshot(undefined))
  next(snapshot({ showBadgeBoard: false, showTestAccountLogin: 'true', unfamiliarKey: true }))
  assert.deepEqual(updates, [defaults, { ...defaults, showBadgeBoard: false }])
  stop()
  assert.equal(calls.at(-1), 'stop')
})

test('each transaction reads the latest document and changes a single flag', async () => {
  const { api, calls } = await repository()
  assert.deepEqual(await api.setClassFeature(teacher, 'showBadgeBoard', false), { ...defaults, showBadgeBoard: false })
  assert.deepEqual(await api.setClassFeature(teacher, 'showTestAccountLogin', true), {
    ...defaults, showBadgeBoard: false, showTestAccountLogin: true,
  })
  assert.deepEqual(calls, [
    { read: 'settings/classFeatures' }, { write: 'settings/classFeatures' },
    { read: 'settings/classFeatures' }, { write: 'settings/classFeatures' },
  ])
})

test('students, inactive administrators and malformed settings cannot start a write', async () => {
  const { api, auth, calls } = await repository()
  await assert.rejects(api.setClassFeature({ uid: 'test-student' }, 'showBadgeBoard', false), { code: 'teacher/forbidden' })
  await assert.rejects(api.setClassFeature({ ...teacher, isAnonymous: true }, 'showBadgeBoard', false), { code: 'teacher/forbidden' })
  await assert.rejects(api.setClassFeature(teacher, 'unknown', false), TypeError)
  await assert.rejects(api.setClassFeature(teacher, 'showBadgeBoard', 'false'), TypeError)
  auth.currentUser = null
  await assert.rejects(api.setClassFeature(teacher, 'showBadgeBoard', false), { code: 'teacher/forbidden' })
  assert.deepEqual(calls, [])
})
