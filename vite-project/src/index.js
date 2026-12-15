import './styles.css'
import './mypage.css'
import './badges.css'
import './localDemo.css'
import { onAuthStateChanged, signInAnonymously, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { auth, DEMO_STUDENT_NAME, firebaseConfigured, googleProvider, isAdminUser, isDemoUser, missingFirebaseConfig, TEACHER_ADMIN_UID } from './firebaseConfig.js'
import { studentLabel } from './accountIdentity.js'
import { ensureStudentProfile, firebaseErrorMessage, watchMyBadge } from './studentRepository.js'
import { badgeById, renderBadge, studentBadgeIds } from './badges.js'
import { watchClassFeatures } from './classFeatures.js'
import { clearLocalDemoSession, enableLocalDemoSession } from './localDemo.js'

document.querySelector('#app').innerHTML = `
  <header class="topbar">
    <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a>
    <div class="header-actions">
      <span class="top-note"><span class="status-dot"></span> 배움과 마음을 차곡차곡</span>
      <div id="auth-area" class="auth-area"><span id="auth-user" class="auth-user" hidden></span><button id="auth-button" class="button button-secondary auth-button" type="button">Google 로그인</button></div>
    </div>
  </header>
  <main>
    <section class="welcome" aria-labelledby="welcome-title">
      <div class="welcome-copy">
        <p class="eyebrow"><span>✳</span> 나를 알아가는 하루 한 장</p>
        <h1 id="welcome-title">오늘의 배움과 마음을<br><span>한 장씩 모아봐요.</span></h1>
        <p class="intro">학교에서 배운 것, 새롭게 느낀 것, 마음에 남은 장면을 기록해요.<br class="desktop-break"> 나만의 보감이 하루하루 자라나요.</p>
        <div class="actions" id="member-actions" hidden>
          <a class="button button-primary" href="/student.html">학생으로 시작하기 <span aria-hidden="true">→</span></a>
          <a class="button button-secondary" href="/roles.html">우리 반 1인 1역</a>
          <a class="button button-secondary" href="/sharedBoard.html">나눔 게시판</a>
          <a id="teacher-monitor-link" class="button button-secondary" href="/teacherMonitor.html" hidden>교사 모니터링 <span aria-hidden="true">↗</span></a>
        </div>
        <div class="login-invitation demo-invitation" id="login-invitation" hidden>
          <button id="demo-login" class="button button-secondary" type="button">테스트 계정으로 시작하기 <span aria-hidden="true">→</span></button>
          <p>발표 중에 작성한 내용은 sn 체험 기록으로 표시돼요.</p>
        </div>
        <p id="auth-message" class="auth-message" role="status" aria-live="polite"></p>
        <p class="privacy-note"><span aria-hidden="true">♡</span> 나의 배움과 마음을 소중히 기록하는 곳</p>
      </div>
      <img class="art-card" src="/images/poetry-welcome.jpg" width="1280" height="720" alt="햇살이 비치는 창가에 펼쳐진 노트와 연필" fetchpriority="high" decoding="async">
    </section>
    <section class="steps" aria-labelledby="steps-title">
      <div class="section-heading"><p class="eyebrow">MY LEARNING JOURNAL</p><h2 id="steps-title">오늘 기록할 수 있는 것들</h2></div>
      <div class="step-grid">
        <article class="step-card"><span class="step-icon chat-icon" aria-hidden="true">배움</span><div><span class="step-number">01 · 돌아보기</span><h3>오늘의 배움과 마음</h3><p>하루 동안 배운 것과 고마웠던 마음을 적어요.</p></div></article>
        <article class="step-card"><span class="step-icon draw-icon" aria-hidden="true">✎</span><div><span class="step-number">02 · 표현하기</span><h3>글과 그림으로 표현</h3><p>일기, 시, 복습 기록과 그림을 남길 수 있어요.</p></div></article>
        <article class="step-card"><span class="step-icon care-icon" aria-hidden="true">♡</span><div><span class="step-number">03 · 함께 살펴보기</span><h3>차곡차곡 쌓이는 기록</h3><p>선생님과 함께 나의 배움과 성장을 살펴봐요.</p></div></article>
      </div>
    </section>
  </main>
  <footer><span>인성보감</span><span>배움과 마음을 모아, 나를 알아가는 시간</span></footer>
`

const authButton = document.querySelector('#auth-button')
const authUser = document.querySelector('#auth-user')
const memberActions = document.querySelector('#member-actions')
const classRolesLink = memberActions.querySelector('a[href="/roles.html"]')
const otherActivitiesLink = memberActions.querySelector('a[href="/student.html"]')
otherActivitiesLink.href = '/student.html?activities=other'
otherActivitiesLink.textContent = '다른 활동 시작하기 →'
otherActivitiesLink.classList.remove('button-primary')
otherActivitiesLink.classList.add('button-secondary')
const loginInvitation = document.querySelector('#login-invitation')
const demoLogin = document.querySelector('#demo-login')
const localDemoLogin = document.createElement('button')
localDemoLogin.id = 'local-demo-login'
localDemoLogin.className = 'button button-secondary local-demo-login'
localDemoLogin.type = 'button'
localDemoLogin.textContent = '12/15 시연·평가용 테스트 계정으로 바로 시작'
document.querySelector('#auth-area').append(localDemoLogin)
const authMessage = document.querySelector('#auth-message')
let stopBadge = () => {}
let pendingRole = null
try { pendingRole = sessionStorage.getItem('google-sign-in-role') } catch {}
let authBusy = false
let authKnown = false
let classFeatures = null
document.querySelector('#teacher-monitor-link')?.remove()
const profileLink = document.createElement('a')
profileLink.className = 'profile-link'
profileLink.href = '/mypage.html'
profileLink.hidden = true
profileLink.setAttribute('aria-label', '학생 마이페이지')
authUser.replaceWith(profileLink)
profileLink.append(authUser)
const headerBadges = document.createElement('span')
headerBadges.className = 'header-badges'
profileLink.append(headerBadges)
new MutationObserver(() => { profileLink.hidden = authUser.hidden }).observe(authUser, { attributes: true, attributeFilter: ['hidden'] })

const studentEntry = document.createElement('a')
studentEntry.href = '/student.html?category=poem'
studentEntry.className = 'button button-primary student-entry'
studentEntry.textContent = '시 · Poem'
document.querySelector('.welcome-copy').insertBefore(studentEntry, memberActions)
const roleNotice = document.createElement('p')
roleNotice.className = 'role-notice'
roleNotice.setAttribute('role', 'status')
roleNotice.hidden = true
document.querySelector('.welcome-copy').insertBefore(roleNotice, document.querySelector('#auth-message'))
const teacherEntry = document.createElement('a')
teacherEntry.href = '#teacher-entry'
teacherEntry.className = 'teacher-entry-link'
teacherEntry.textContent = '서울초등학교'
const footer = document.querySelector('footer')
const footerNote = document.createElement('small')
footerNote.className = 'teacher-entry-note'
footerNote.append(teacherEntry)
footer.append(footerNote)
const badgeBoardNote = document.createElement('small')
badgeBoardNote.className = 'teacher-entry-note'
badgeBoardNote.hidden = true
const badgeBoardLink = document.createElement('a')
badgeBoardLink.href = '/badgeBoard.html'
badgeBoardLink.className = 'teacher-entry-link'
badgeBoardLink.textContent = '우리 반 뱃지 게시판'
badgeBoardNote.append(badgeBoardLink)
footer.append(badgeBoardNote)

async function enterAsStudent() {
  if (authBusy) return
  if (!auth || !firebaseConfigured) {
    showAuthMessage(`학생 입장을 위해 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
    return
  }
  if (auth.currentUser) {
    try {
      await ensureStudentProfile(auth.currentUser)
      window.location.assign('/student.html?category=poem')
    } catch (error) { showAuthMessage(firebaseErrorMessage(error), true) }
    return
  }
  pendingRole = 'student'
  const user = await handleGoogleSignIn()
  if (user && pendingRole === 'student') {
    pendingRole = null
    await finishRoleEntry(user, 'student')
  }
}

async function enterAsTeacher() {
  if (authBusy) return
  if (!auth || !firebaseConfigured) {
    roleNotice.textContent = `교사 로그인을 위해 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`
    roleNotice.hidden = false
    return
  }
  if (auth.currentUser) {
    await finishRoleEntry(auth.currentUser, 'teacher')
    return
  }
  roleNotice.hidden = true
  pendingRole = 'teacher'
  const user = await handleGoogleSignIn()
  if (user && pendingRole === 'teacher') {
    pendingRole = null
    await finishRoleEntry(user, 'teacher')
  }
}

async function enterAsOtherActivities() {
  if (authBusy) return
  if (!auth || !firebaseConfigured) {
    showAuthMessage(`활동을 열려면 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
    return
  }
  if (auth.currentUser) {
    try {
      await ensureStudentProfile(auth.currentUser)
      window.location.assign('/student.html?activities=other')
    } catch (error) { showAuthMessage(firebaseErrorMessage(error), true) }
    return
  }
  pendingRole = 'other'
  const user = await handleGoogleSignIn()
  if (user && pendingRole === 'other') {
    pendingRole = null
    await finishRoleEntry(user, 'other')
  }
}

async function finishRoleEntry(user, role) {
  if (role === 'student' || role === 'other') {
    try {
      await ensureStudentProfile(user)
      window.location.assign(role === 'other' ? '/student.html?activities=other' : '/student.html?category=poem')
    } catch (error) { showAuthMessage(firebaseErrorMessage(error), true) }
  } else if (user?.uid === TEACHER_ADMIN_UID && isAdminUser(user)) {
    window.location.assign('/teacherMonitor.html')
  } else {
    roleNotice.textContent = '교사 계정으로 로그인해야 입장할 수 있습니다.'
    roleNotice.hidden = false
  }
}

studentEntry.addEventListener('click', event => { event.preventDefault(); enterAsStudent() })
otherActivitiesLink.addEventListener('click', event => { event.preventDefault(); enterAsOtherActivities() })
teacherEntry.addEventListener('click', event => { event.preventDefault(); enterAsTeacher() })
demoLogin.addEventListener('click', enterAsDemo)
localDemoLogin.addEventListener('click', () => {
  enableLocalDemoSession()
  window.location.assign('/student.html?category=poem&localDemo=1')
})

function showAuthMessage(message, isError = false) {
  authMessage.textContent = message
  authMessage.classList.toggle('is-error', isError)
}

function setAuthBusy(busy) {
  authBusy = busy
  authButton.disabled = busy || (!auth?.currentUser && !firebaseConfigured)
  demoLogin.disabled = busy || !firebaseConfigured
  localDemoLogin.disabled = busy
}

function renderFeatureAccess(user) {
  loginInvitation.hidden = !authKnown || Boolean(user) || !classFeatures?.showTestAccountLogin
  badgeBoardNote.hidden = !authKnown || isDemoUser(user) || !classFeatures?.showBadgeBoard
}

function renderUser(user) {
  stopBadge()
  stopBadge = () => {}
  authKnown = true
  const isSignedIn = Boolean(user)
  const isDemo = isDemoUser(user)
  if (user) clearLocalDemoSession()
  localDemoLogin.hidden = isSignedIn
  memberActions.hidden = !isSignedIn
  renderFeatureAccess(user)
  classRolesLink.hidden = isDemo
  footerNote.hidden = isDemo
  authUser.hidden = !isSignedIn
  authButton.textContent = isSignedIn ? '로그아웃' : 'Google 로그인'
  setAuthBusy(authBusy)
  if (isSignedIn) {
    stopBadge = watchMyBadge(user, badge => {
      headerBadges.innerHTML = studentBadgeIds(badge).map(id => renderBadge(id, { compact: true })).join('')
      profileLink.setAttribute('aria-label', `학생 마이페이지, ${studentBadgeIds(badge).map(id => badgeById[id]?.name).filter(Boolean).join(', ')}`)
    }, error => console.error('Badge lookup failed:', error))
    authUser.textContent = isDemo ? `${DEMO_STUDENT_NAME} · 발표용` : studentLabel(user)
    showAuthMessage(isDemo ? 'sn 체험 계정으로 입장했어요.' : 'Google 로그인되었습니다.')
  } else if (!firebaseConfigured) {
    showAuthMessage(`Firebase 환경 변수 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
  } else {
    headerBadges.innerHTML = ''
    authUser.textContent = ''
  }
}

async function enterAsDemo() {
  if (!auth || !authKnown || !classFeatures?.showTestAccountLogin || authBusy || auth.currentUser) return
  setAuthBusy(true)
  showAuthMessage('발표용 계정을 준비하고 있어요.')
  try {
    const { user } = await signInAnonymously(auth)
    await finishRoleEntry(user, 'student')
  } catch (error) {
    const messages = {
      'auth/operation-not-allowed': 'Firebase 인증 설정에서 익명 로그인을 사용 설정해 주세요.',
      'auth/network-request-failed': '연결을 확인한 뒤 다시 시도해 주세요.',
      'auth/too-many-requests': '요청이 많아요. 잠시 후 다시 시도해 주세요.',
    }
    showAuthMessage(messages[error.code] || '발표용 계정에 연결하지 못했어요. 다시 시도해 주세요.', true)
  } finally {
    setAuthBusy(false)
  }
}

async function handleGoogleSignIn() {
  if (!auth || !googleProvider) return
  setAuthBusy(true)
  showAuthMessage('Google 로그인 창을 여는 중이에요.')
  try {
    googleProvider.setCustomParameters({ prompt: 'select_account' })
    const credential = await signInWithPopup(auth, googleProvider)
    return credential.user
  } catch (error) {
    pendingRole = null
    console.error('Google sign-in failed:', error?.code)
    const messages = {
      'auth/popup-closed-by-user': '로그인 창이 닫혔어요. 원하면 다시 시도해 주세요.',
      'auth/popup-blocked': '브라우저에서 팝업이 차단되었어요. 팝업을 허용하고 다시 시도해 주세요.',
      'auth/unauthorized-domain': '현재 접속 주소가 Firebase에서 허용되지 않았어요. Firebase Console > Authentication > 설정 > 승인된 도메인에 이 사이트의 호스트를 추가해 주세요.',
      'auth/operation-not-allowed': 'Firebase Console에서 Google 로그인 제공자를 사용 설정해 주세요.',
      'auth/invalid-api-key': 'Firebase API 키 설정을 확인해 주세요.',
      'auth/operation-not-supported-in-this-environment': '현재 브라우저 환경에서 팝업 로그인을 지원하지 않아요. 다시 로그인해 리디렉션 방식으로 진행해 주세요.',
      'auth/network-request-failed': '네트워크 연결이 불안정해 Google 로그인을 완료하지 못했어요. 연결을 확인하고 다시 시도해 주세요.',
      'auth/timeout': 'Google 로그인 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.',
      'auth/internal-error': 'Firebase 인증 설정에서 문제가 발생했어요. Google 제공자 설정과 OAuth 승인 도메인을 확인해 주세요.',
      'auth/cancelled-popup-request': '로그인 요청이 취소되었어요.',
    }
    if (error.code === 'auth/popup-blocked' || error.code === 'auth/operation-not-supported-in-this-environment') {
      try {
        showAuthMessage('팝업을 열 수 없어 Google 로그인 페이지로 이동할게요.')
        try { sessionStorage.setItem('google-sign-in-role', pendingRole || 'student') } catch {}
        await signInWithRedirect(auth, googleProvider)
        return
      } catch (redirectError) {
        try { sessionStorage.removeItem('google-sign-in-role') } catch {}
        console.error('Google redirect sign-in failed:', redirectError?.code)
        showAuthMessage(messages[redirectError.code] || 'Google 로그인 페이지로 이동하지 못했어요. 네트워크와 Firebase 설정을 확인해 주세요.', true)
      }
    } else {
      showAuthMessage(messages[error.code] || 'Google 로그인에 실패했어요. 네트워크, Google 로그인 제공자, 승인 도메인 설정을 확인해 주세요.', true)
    }
  } finally {
    setAuthBusy(false)
  }
}

authButton.addEventListener('click', async () => {
  if (!auth || authBusy) return
  if (auth.currentUser) {
    setAuthBusy(true)
    try {
      await signOut(auth)
      showAuthMessage('로그아웃했습니다.')
    } catch (error) {
      console.error('Sign-out failed:', error)
      showAuthMessage('로그아웃하지 못했어요. 다시 시도해 주세요.', true)
    } finally {
      setAuthBusy(false)
    }
  } else {
    await enterAsStudent()
  }
})

function applyClassFeatures(features) {
  classFeatures = features
  renderFeatureAccess(auth?.currentUser)
}

watchClassFeatures(applyClassFeatures, () => applyClassFeatures(null))

if (auth) {
  onAuthStateChanged(auth, async user => {
    renderUser(user)
    const role = pendingRole || (user ? (() => { try { return sessionStorage.getItem('google-sign-in-role') } catch { return null } })() : null)
    if (!user || !role) return
    pendingRole = null
    try { sessionStorage.removeItem('google-sign-in-role') } catch {}
    await finishRoleEntry(user, role)
  }, error => {
    console.error('Firebase auth state failed:', error)
    showAuthMessage('로그인 상태를 확인하지 못했어요. Firebase 설정을 확인해 주세요.', true)
  })
} else {
  renderUser(null)
}
