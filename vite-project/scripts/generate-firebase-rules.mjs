import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const mode = process.argv[2] || 'development'
const env = loadEnv(mode, projectRoot, 'VITE_FIREBASE_')
const readUids = value => [...new Set((value || '').split(',').map(uid => uid.trim()).filter(Boolean))]
const adminUids = readUids(env.VITE_FIREBASE_ADMIN_UID)
const testUids = readUids(env.VITE_FIREBASE_TEST_UID)

if (!adminUids.length || [...adminUids, ...testUids].some(uid => uid.length > 128 || /[/\u0000-\u001f\u007f]/.test(uid))) {
  throw new Error('Check the comma-separated admin and optional test UIDs, then run npm run firebase:rules again.')
}

for (const name of ['firestore', 'storage']) {
  const template = await readFile(new URL(`../${name}.rules.example`, import.meta.url), 'utf8')
  const output = '// Generated from the selected Vite environment. Regenerate when the admin UID list changes.\n'
    + template.replaceAll('REPLACE_WITH_ADMIN_UIDS', JSON.stringify(adminUids))
      .replaceAll('REPLACE_WITH_TEST_UIDS', JSON.stringify(testUids))
  await writeFile(new URL(`../${name}.rules`, import.meta.url), output)
  console.log(`Generated ${name}.rules (${mode}). Apply this file in the Firebase console; nothing was deployed.`)
}
