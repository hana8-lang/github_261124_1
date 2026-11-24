import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'

const source = await readFile(new URL('../src/firebaseConfig.js', import.meta.url), 'utf8')

async function access(adminUid) {
  const dependencies = {
    'firebase/app': { getApp: () => ({}), getApps: () => [], initializeApp: () => ({}) },
    'firebase/auth': { getAuth: () => ({}), GoogleAuthProvider: class {} },
    'firebase/firestore': { getFirestore: () => ({}) },
    'firebase/storage': { getStorage: () => ({}) },
  }
  const env = Object.fromEntries(['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID'].map(key => [`VITE_FIREBASE_${key}`, 'test-value']))
  if (adminUid !== undefined) env.VITE_FIREBASE_ADMIN_UID = adminUid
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

test('only the exact configured UID grants teacher access', async () => {
  const isAdmin = await access(' teacher-admin ')
  assert.equal(isAdmin({ uid: 'teacher-admin' }), true)
  assert.equal(isAdmin({ uid: 'student' }), false)
  assert.equal(isAdmin({ uid: 'teacher-admin-other' }), false)
  assert.equal(isAdmin(null), false)
})
