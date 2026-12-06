import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const missingFirebaseConfig = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key)

export const firebaseConfigured = missingFirebaseConfig.length === 0

export const firebaseApp = firebaseConfigured
  ? (getApps().length ? getApp() : initializeApp(firebaseConfig))
  : null

export const auth = firebaseApp ? getAuth(firebaseApp) : null
export const db = firebaseApp ? getFirestore(firebaseApp) : null
export const storage = firebaseApp ? getStorage(firebaseApp) : null
export const adminUids = [...new Set((import.meta.env.VITE_FIREBASE_ADMIN_UID || '').split(',').map(uid => uid.trim()).filter(Boolean))]

export function isAdminUser(user) {
  return Boolean(user?.uid && adminUids.includes(user.uid))
}

export const googleProvider = firebaseConfigured
  ? new GoogleAuthProvider()
  : null

if (!firebaseConfigured) {
  console.warn(
    `[인성보감] Firebase 환경 변수가 비어 있습니다: ${missingFirebaseConfig.join(', ')}`,
  )
}
