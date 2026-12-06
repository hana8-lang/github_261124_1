import './styles.css'
import './mypage.css'
import './badges.css'
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { auth, firebaseConfigured, googleProvider, isAdminUser, missingFirebaseConfig } from './firebaseConfig.js'
import { ensureStudentProfile, watchMyBadge } from './studentRepository.js'
import { badgeById, renderBadge, studentBadgeIds } from './badges.js'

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
          <a id="teacher-monitor-link" class="button button-secondary" href="/teacherMonitor.html" hidden>교사 모니터링 <span aria-hidden="true">↗</span></a>
        </div>
        <div class="login-invitation" id="login-invitation">
          <p>활동을 시작하려면 Google 계정으로 로그인해 주세요.</p>
          <button class="button button-primary google-login" type="button">Google로 로그인하고 시작하기 <span aria-hidden="true">→</span></button>
        </div>
        <p id="auth-message" class="auth-message" role="status" aria-live="polite"></p>
        <p class="privacy-note"><span aria-hidden="true">♡</span> 나의 배움과 마음을 소중히 기록하는 곳</p>
      </div>
      <div class="art-card" role="img" aria-label="따뜻한 햇살 아래 언덕과 꽃이 있는 풍경">
        <div class="sun"></div><div class="cloud cloud-one"></div><div class="cloud cloud-two"></div>
        <div class="hill hill-back"></div><div class="hill hill-front"></div>
        <div class="flower flower-one">✿</div><div class="flower flower-two">✿</div>
        <div class="art-caption"><span>오늘의 나를 발견해요</span><span class="caption-heart">♥</span></div>
      </div>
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
const otherActivitiesLink = memberActions.querySelector('a[href="/student.html"]')
otherActivitiesLink.href = '/student.html?activities=other'
otherActivitiesLink.textContent = '다른 활동 시작하기 →'
otherActivitiesLink.classList.remove('button-primary')
otherActivitiesLink.classList.add('button-secondary')
const loginInvitation = document.querySelector('#login-invitation')
loginInvitation.hidden = true
const authMessage = document.querySelector('#auth-message')
let stopBadge = () => {}
let pendingRole = null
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
teacherEntry.textContent = '교사 입장'
const footer = document.querySelector('footer')
const footerNote = document.createElement('small')
footerNote.className = 'teacher-entry-note'
footerNote.append(teacherEntry)
footer.append(footerNote)
const badgeBoardNote = document.createElement('small')
badgeBoardNote.className = 'teacher-entry-note'
const badgeBoardLink = document.createElement('a')
badgeBoardLink.href = '/badgeBoard.html'
badgeBoardLink.className = 'teacher-entry-link'
badgeBoardLink.textContent = '우리 반 뱃지 게시판'
badgeBoardNote.append(badgeBoardLink)
footer.append(badgeBoardNote)

async function enterAsStudent() {
  if (!auth || !firebaseConfigured) {
    showAuthMessage(`학생 입장을 위해 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
    return
  }
  if (auth.currentUser) {
    try {
      await ensureStudentProfile(auth.currentUser)
      window.location.assign('/student.html?category=poem')
    } catch (error) { showAuthMessage(`학생 정보를 준비하지 못했습니다. ${error.message}`, true) }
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
  if (!auth || !firebaseConfigured) {
    roleNotice.textContent = `교사 로그인을 위해 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`
    roleNotice.hidden = false
    return
  }
  if (auth.currentUser && isAdminUser(auth.currentUser)) {
    window.location.assign('/teacherMonitor.html')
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
  if (!auth || !firebaseConfigured) {
    showAuthMessage(`활동을 열려면 Firebase 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
    return
  }
  if (auth.currentUser) {
    try {
      await ensureStudentProfile(auth.currentUser)
      window.location.assign('/student.html?activities=other')
    } catch (error) { showAuthMessage(`학생 정보를 준비하지 못했습니다. ${error.message}`, true) }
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
    } catch (error) { showAuthMessage(`학생 정보를 준비하지 못했습니다. ${error.message}`, true) }
  } else if (isAdminUser(user)) {
    window.location.assign('/teacherMonitor.html')
  } else {
    roleNotice.textContent = '이 계정은 교사 관리자로 등록되어 있지 않습니다. 학생으로 입장하려면 학생 버튼을 눌러 주세요.'
    roleNotice.hidden = false
  }
}

studentEntry.addEventListener('click', event => { event.preventDefault(); enterAsStudent() })
otherActivitiesLink.addEventListener('click', event => { event.preventDefault(); enterAsOtherActivities() })
teacherEntry.addEventListener('click', event => { event.preventDefault(); enterAsTeacher() })

function showAuthMessage(message, isError = false) {
  authMessage.textContent = message
  authMessage.classList.toggle('is-error', isError)
}

function renderUser(user) {
  stopBadge()
  stopBadge = () => {}
  const isSignedIn = Boolean(user)
  memberActions.hidden = !isSignedIn
  loginInvitation.hidden = true
  authUser.hidden = !isSignedIn
  authButton.textContent = isSignedIn ? '로그아웃' : 'Google 로그인'
  authButton.disabled = !isSignedIn && !firebaseConfigured
  if (isSignedIn) {
    stopBadge = watchMyBadge(user, badge => {
      headerBadges.innerHTML = studentBadgeIds(badge).map(id => renderBadge(id, { compact: true })).join('')
      profileLink.setAttribute('aria-label', `학생 마이페이지, ${studentBadgeIds(badge).map(id => badgeById[id]?.name).filter(Boolean).join(', ')}`)
    }, error => console.error('Badge lookup failed:', error))
    authUser.textContent = `${user.displayName || user.email || '로그인됨'}님`
    showAuthMessage('Google 로그인되었습니다.')
  } else if (!firebaseConfigured) {
    showAuthMessage(`Firebase 환경 변수 설정이 필요합니다: ${missingFirebaseConfig.join(', ')}`, true)
  } else {
    headerBadges.innerHTML = ''
    authUser.textContent = ''
  }
  document.querySelectorAll('.google-login').forEach(button => {
    button.disabled = !firebaseConfigured
    if (!firebaseConfigured) button.title = '.env에 Firebase 설정값을 입력한 뒤 개발 서버를 다시 시작해 주세요.'
  })
}

async function handleGoogleSignIn() {
  if (!auth || !googleProvider) return
  authButton.disabled = true
  document.querySelectorAll('.google-login').forEach(button => { button.disabled = true })
  showAuthMessage('Google 로그인 창을 여는 중이에요.')
  try {
    googleProvider.setCustomParameters({ prompt: 'select_account' })
    const credential = await signInWithPopup(auth, googleProvider)
    return credential.user
  } catch (error) {
    pendingRole = null
    console.error('Google sign-in failed:', error)
    const messages = {
      'auth/popup-closed-by-user': '로그인 창이 닫혔어요. 원하면 다시 시도해 주세요.',
      'auth/popup-blocked': '브라우저에서 팝업이 차단되었어요. 팝업을 허용하고 다시 시도해 주세요.',
      'auth/unauthorized-domain': 'Firebase Authentication의 승인된 도메인에 현재 주소를 추가해 주세요.',
      'auth/cancelled-popup-request': '로그인 요청이 취소되었어요.',
    }
    showAuthMessage(messages[error.code] || 'Google 로그인에 실패했어요. Firebase 설정과 로그인 제공자 상태를 확인해 주세요.', true)
  } finally {
    authButton.disabled = false
    document.querySelectorAll('.google-login').forEach(button => { button.disabled = false })
  }
}

authButton.addEventListener('click', async () => {
  if (auth.currentUser) {
    authButton.disabled = true
    try {
      await signOut(auth)
      showAuthMessage('로그아웃했습니다.')
    } catch (error) {
      console.error('Sign-out failed:', error)
      showAuthMessage('로그아웃하지 못했어요. 다시 시도해 주세요.', true)
    } finally {
      authButton.disabled = false
    }
  } else {
    await enterAsStudent()
  }
})

document.querySelectorAll('.google-login').forEach(button => button.addEventListener('click', enterAsStudent))

if (auth) {
  onAuthStateChanged(auth, async user => {
    renderUser(user)
    const role = pendingRole
    if (!user || !role) return
    pendingRole = null
    await finishRoleEntry(user, role)
  }, error => {
    console.error('Firebase auth state failed:', error)
    showAuthMessage('로그인 상태를 확인하지 못했어요. Firebase 설정을 확인해 주세요.', true)
  })
} else {
  renderUser(null)
}
