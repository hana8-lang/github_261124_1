import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { SourceTextModule, SyntheticModule } from 'node:vm'
import * as model from '../src/rolesModel.js'
import { studentCode } from '../src/accountIdentity.js'

const user = { uid: 'student-a' }
const teacher = { uid: 'teacher' }
const input = { displayName: 'Alice', roles: [{ name: 'Recorder', field: 'words' }], guide: 'How to help', connectionMemo: 'Compare costs', character: model.DEFAULT_CHARACTER }
const profile = uid => model.validateRoleProfile(uid, { ...input, displayName: uid })
const source = await readFile(new URL('../src/rolesRepository.js', import.meta.url), 'utf8')

async function repository({ signedIn = user, profiles = {}, schemaVersion = 2, afterRead } = {}) {
  const config = { auth: { currentUser: signedIn }, db: {}, isAdminUser: value => value?.uid === teacher.uid, isDemoUser: value => Boolean(value?.isAnonymous) }
  const calls = []
  const listeners = []
  const firestore = {
    collection: (_db, name) => name,
    doc: (_db, name, id) => `${name}/${id}`,
    query: (...args) => args,
    where: (...args) => args,
    serverTimestamp: () => 'SERVER_TIMESTAMP',
    onSnapshot: (path, options, next, error) => { listeners.push({ path, options, next, error }); return () => {} },
    runTransaction: async (_db, callback) => callback({
      get: async path => { calls.push(['get', path]); afterRead?.(config); return { data: () => ({ profiles, schemaVersion }) } },
      set: (path, data) => calls.push(['set', path, data]),
    }),
  }
  const dependencies = { 'firebase/firestore': firestore, './firebaseConfig.js': config, './rolesModel.js': model }
  const module = new SourceTextModule(source)
  await module.link(name => new SyntheticModule(Object.keys(dependencies[name]), function () {
    Object.entries(dependencies[name]).forEach(([key, value]) => this.setExport(key, value))
  }))
  await module.evaluate()
  return { api: module.namespace, calls, config, listeners }
}

test('profiles accept one or two distinct roles and reject extra or invalid roles', () => {
  assert.equal(model.validateRoleProfile(user.uid, input).roles.length, 1)
  const second = { name: 'Budget keeper', field: 'budget' }
  assert.equal(model.validateRoleProfile(user.uid, { ...input, roles: [...input.roles, second] }).roles.length, 2)
  for (const roles of [[], [...input.roles, second, { name: 'Third', field: 'measure' }], [...input.roles, input.roles[0]], [{ name: '', field: 'words' }], [{ name: 'Unknown', field: 'wrong' }]]) {
    assert.throws(() => model.validateRoleProfile(user.uid, { ...input, roles }), { code: 'roles/invalid-profile' })
  }
})

test('stats count students, role assignments and double roles separately', () => {
  const a = profile('a')
  const b = { ...profile('b'), roles: [...input.roles, { name: 'Budget', field: 'budget' }] }
  assert.deepEqual(model.roleStats([a, b]), { capacity: 25, students: 2, roles: 3, doubleRoles: 1 })
  assert.equal(model.roleStats([]).roles, 0)
})

test('student choices use codes, omit registered and sn accounts, and deduplicate wages', () => {
  const choices = model.roleStudentChoices({ uid: teacher.uid, displayName: 'Teacher', email: 'teacher@example.test' }, [profile('already')], [
    { uid: 'student-b', displayName: 'Bob', email: 'bob@example.test' },
    { uid: 'student-b', displayName: 'Bob' },
    { uid: 'already', displayName: 'Registered' },
    { uid: 'student-c', displayName: 'Chris', email: 'chris@example.test' },
    { uid: 'sn-fixture', isDemo: true },
  ])
  assert.deepEqual(choices.map(person => person.uid).sort(), ['student-b', 'student-c', teacher.uid])
  assert.equal(choices.some(person => Object.hasOwn(person, 'email')), false)
  assert.match(choices.find(person => person.uid === 'student-b').displayName, new RegExp(studentCode('student-b')))
  assert.equal(choices.find(person => person.uid === teacher.uid).isSelf, true)
})

test('unnamed accounts never fall back to displaying the UID', () => {
  const choices = model.roleStudentChoices(user, [], [{ uid: 'private-peer-id' }])
  const peer = choices.find(person => person.uid === 'private-peer-id')
  const own = choices.find(person => person.uid === user.uid)
  assert.notEqual(peer.displayName, peer.uid)
  assert.notEqual(own.displayName, own.uid)
})

test('field, role count and text filters compose across both roles and writing', () => {
  const a = profile('Alice')
  const b = { ...profile('Bob'), roles: [...input.roles, { name: 'Budget keeper', field: 'budget' }], guide: 'Circle costs' }
  assert.deepEqual(model.filterRoleProfiles([a, b], { field: 'budget', count: '2', search: `${studentCode('Bob')} circle` }).map(p => p.uid), ['Bob'])
  assert.equal(model.filterRoleProfiles([a, b], { count: '1' }).length, 1)
  assert.equal(model.filterRoleProfiles([a, b], { search: 'unknown' }).length, 0)
})

test('wage totals keep points and currency separate and group by uid', () => {
  const totals = model.summarizeWages([
    { uid: 'a', amount: 500, unit: 'won' }, { uid: 'a', amount: '10', unit: 'points' },
    { uid: 'b', amount: 25, unit: 'points' }, { uid: 'a', amount: -10, unit: 'won' },
  ])
  assert.deepEqual(totals.get('a'), { count: 3, won: 500, points: 10 })
  assert.deepEqual(totals.get('b'), { count: 1, won: 0, points: 25 })
})

test('character options are normalized and cannot inject markup', () => {
  const c = model.normalizeCharacter({ hair: 'invalid', expression: 'wink', accessory: 'book', background: '<script>' })
  assert.equal(c.hair, 'short')
  assert.equal(c.background, model.DEFAULT_CHARACTER.background)
  assert.equal(model.characterSVG({ background: '<script>' }).includes('<script>'), false)
  assert.notEqual(model.characterSVG({ hair: 'short' }), model.characterSVG({ hair: 'bob' }))
})

test('students only subscribe to their own wage query while teachers see all', async () => {
  for (const signedIn of [user, teacher]) {
    const { api, listeners } = await repository({ signedIn })
    api.watchRoleWages(signedIn, () => {}, () => {})
    assert.deepEqual(listeners[0].path, signedIn === teacher ? 'wageEntries' : ['wageEntries', ['uid', '==', user.uid]])
  }
})

test('saving uses an atomic board update and preserves other students', async () => {
  const existing = profile('student-b')
  const { api, calls } = await repository({ profiles: { 'student-b': existing } })
  await api.saveRoleProfile(user, user.uid, input)
  assert.equal(calls[0][1], 'classRoleBoards/main')
  const data = calls[1][2]
  assert.equal(data.schemaVersion, 2)
  assert.deepEqual(data.profiles['student-b'], existing)
  assert.equal(data.profiles[user.uid].roles.length, 1)
  assert.equal(data.updatedUid, user.uid)
  assert.equal(data.updatedAt, 'SERVER_TIMESTAMP')
})

test('a teacher sanitizes legacy role cards without copying their names or changing role contents', async () => {
  const legacy = { ...profile(user.uid), displayName: 'Private name', updatedAt: 'ORIGINAL' }
  const { api, calls } = await repository({ signedIn: teacher, schemaVersion: 1, profiles: { [user.uid]: legacy } })
  await api.sanitizeLegacyRoleBoard(teacher)
  assert.deepEqual(calls[1][2].profiles[user.uid], { ...profile(user.uid), updatedAt: 'ORIGINAL' })
  assert.equal(calls[1][2].schemaVersion, 2)
})

test('capacity blocks a twenty-sixth student but allows an existing card update', async () => {
  const profiles = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`student-${i}`, profile(`student-${i}`)]))
  const full = await repository({ profiles })
  await assert.rejects(full.api.saveRoleProfile(user, user.uid, input), { code: 'roles/full' })
  assert.equal(full.calls.some(call => call[0] === 'set'), false)
  const existing = await repository({ profiles, signedIn: { uid: 'student-0' } })
  await existing.api.saveRoleProfile({ uid: 'student-0' }, 'student-0', input)
  assert.equal(Object.keys(existing.calls.at(-1)[2].profiles).length, 25)
})

test('peer edits, signed-out saves and account switches cannot write profiles', async () => {
  const own = await repository()
  await assert.rejects(own.api.saveRoleProfile(user, 'peer', input), { code: 'roles/forbidden' })
  const signedOut = await repository({ signedIn: null })
  await assert.rejects(signedOut.api.saveRoleProfile(null, user.uid, input), { code: 'roles/forbidden' })
  const changed = await repository({ afterRead: config => { config.auth.currentUser = teacher } })
  await assert.rejects(changed.api.saveRoleProfile(user, user.uid, input), { code: 'roles/forbidden' })
  assert.equal(changed.calls.some(call => call[0] === 'set'), false)
})

test('teacher edits and role removal target the chosen student without changing wages', async () => {
  const profiles = { [user.uid]: profile(user.uid), other: profile('other') }
  const teacherRepo = await repository({ signedIn: teacher, profiles })
  await teacherRepo.api.saveRoleProfile(teacher, user.uid, input)
  assert.equal(teacherRepo.calls.at(-1)[2].updatedUid, user.uid)
  const ownRepo = await repository({ profiles })
  await ownRepo.api.removeRoleProfile(user, user.uid)
  const write = ownRepo.calls.at(-1)
  assert.equal(write[1], 'classRoleBoards/main')
  assert.deepEqual(Object.keys(write[2].profiles), ['other'])
})
