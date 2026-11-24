import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const mode = process.argv[2] || 'development'
const uid = (loadEnv(mode, projectRoot, 'VITE_FIREBASE_').VITE_FIREBASE_ADMIN_UID || '').trim()

if (!uid || uid.length > 128 || /[\u0000-\u001f\u007f]/.test(uid)) {
  throw new Error('Set a valid VITE_FIREBASE_ADMIN_UID in .env, then run npm run firebase:rules again.')
}

for (const name of ['firestore', 'storage']) {
  const template = await readFile(new URL(`../${name}.rules.example`, import.meta.url), 'utf8')
  const output = '// Generated from the selected Vite environment. Regenerate when the admin UID changes.\n'
    + template.replaceAll("'REPLACE_WITH_ADMIN_UID'", JSON.stringify(uid))
  await writeFile(new URL(`../${name}.rules`, import.meta.url), output)
  console.log(`Generated ${name}.rules (${mode}). Apply this file in the Firebase console; nothing was deployed.`)
}
