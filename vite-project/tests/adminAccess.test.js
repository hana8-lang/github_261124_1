import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'
import { studentLabel } from '../src/accountIdentity.js'

const source = await readFile(new URL('../src/firebaseConfig.js', import.meta.url), 'utf8')

test('identity labels stay generic before authentication and omit supplied profile data', () => {
  assert.equal(studentLabel(null), '학생')
  assert.match(studentLabel({ uid: 'sn-fixture', isDemo: true }), /^sn · /)
  assert.doesNotMatch(studentLabel({ uid: 'student-fixture', displayName: 'Private name', email: 'private@example.test' }), /Private name|private@example.test/)
})

async function access(adminUid, testUid) {
  const dependencies = {
    'firebase/app': { getApp: () => ({}), getApps: () => [], initializeApp: () => ({}) },
    'firebase/auth': { getAuth: () => ({}), GoogleAuthProvider: class {} },
    'firebase/firestore': { getFirestore: () => ({}) },
    'firebase/storage': { getStorage: () => ({}) },
    './accountIdentity.js': { DEMO_LABEL: 'sn' },
  }
  const env = Object.fromEntries(['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID'].map(key => [`VITE_FIREBASE_${key}`, 'test-value']))
  if (adminUid !== undefined) env.VITE_FIREBASE_ADMIN_UID = adminUid
  if (testUid !== undefined) env.VITE_FIREBASE_TEST_UID = testUid
  const module = new SourceTextModule(source, { initializeImportMeta: meta => { meta.env = env } })
  await module.link(name => new SyntheticModule(Object.keys(dependencies[name]), function () {
    Object.entries(dependencies[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return module.namespace.isAdminUser
}

test('unset or blank admin UID never grants teacher access', async () => {
  for (const uid of [undefined, '', '  ']) {
    const isAdmin = await access(uid)
    for (const user of [null, {}, { uid: '' }, { uid: 'teacher' }]) assert.equal(isAdmin(user), false)
  }
})

test('a configured sn account cannot become an administrator even when both lists contain it', async () => {
  const isAdmin = await access('teacher-admin, sn-fixture', ' sn-fixture ')
  assert.equal(isAdmin({ uid: 'sn-fixture', isAnonymous: false }), false)
  assert.equal(isAdmin({ uid: 'teacher-admin', isAnonymous: false }), true)
})

test('only the exact configured UID grants teacher access', async () => {
  const isAdmin = await access(' teacher-admin ')
  assert.equal(isAdmin({ uid: 'teacher-admin' }), true)
  assert.equal(isAdmin({ uid: 'teacher-admin', isAnonymous: true }), false)
  assert.equal(isAdmin({ uid: 'student' }), false)
  assert.equal(isAdmin({ uid: 'teacher-admin-other' }), false)
  assert.equal(isAdmin(null), false)
})
