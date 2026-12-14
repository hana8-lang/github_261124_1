import './styles.css'
import './badges.css'
import './badgeBoard.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isDemoUser } from './firebaseConfig.js'
import { studentLabel } from './accountIdentity.js'
import { BADGE_CATALOG, defaultBadgeId, renderBadge } from './badges.js'
import { CLASS_ATTENDANCE_NUMBERS, watchClassBadgeBoard } from './studentRepository.js'
import { watchClassFeatures } from './classFeatures.js'

const app = document.querySelector('#badge-board-app')
const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
let stopBoard = () => {}
let stopFeatures = () => {}

function orderedEntries(entries) {
  const numbered = new Map()
  const unnumbered = []
  for (const entry of entries) {
    if (CLASS_ATTENDANCE_NUMBERS.includes(entry.studentNumber)) {
      if (!numbered.has(entry.studentNumber)) numbered.set(entry.studentNumber, [])
      numbered.get(entry.studentNumber).push(entry)
    } else unnumbered.push(entry)
  }
  let placeholdersLeft = Math.max(0, CLASS_ATTENDANCE_NUMBERS.length - entries.length)
  const roster = CLASS_ATTENDANCE_NUMBERS.flatMap(studentNumber => {
    const matching = numbered.get(studentNumber) || []
    if (matching.length) return matching.sort((a, b) => a.uid.localeCompare(b.uid))
    if (!placeholdersLeft) return []
    placeholdersLeft -= 1
    return [{ uid: `empty-${studentNumber}`, studentNumber, badgeIds: [defaultBadgeId], placeholder: true }]
  })
  unnumbered.sort((a, b) => a.uid.localeCompare(b.uid))
  return [...roster, ...unnumbered]
}

function render(entries = [], { loading = true, error = '' } = {}) {
  const legend = BADGE_CATALOG.map(badge => renderBadge(badge.id, { compact: true })).join('')
  const rows = orderedEntries(entries).map(entry => {
    const badges = (entry.badgeIds || [defaultBadgeId]).map(id => renderBadge(id)).join('')
    const label = entry.placeholder ? '미등록' : studentLabel(entry)
    return `<article class="badge-board-row${entry.placeholder ? ' is-placeholder' : ''}"><span class="badge-board-number">${entry.studentNumber ? `${safe(entry.studentNumber)}번` : '번호 미등록'}</span><strong class="badge-board-name">${safe(label)}</strong><div class="badge-board-shelf" aria-label="${safe(label)} 보유 뱃지">${badges}</div></article>`
  }).join('')
  app.innerHTML = `<header class="topbar"><a class="brand" href="/">인성보감</a><nav class="student-nav"><a href="/student.html">시 노트북</a><a href="/mypage.html">마이페이지</a></nav></header><main class="badge-board-main"><header class="badge-board-heading"><p class="eyebrow">OUR CLASS</p><h1>우리 반 뱃지 게시판</h1><p>친구들의 뱃지를 출석번호 순서로 살펴봐요.</p></header><details class="badge-board-legend"><summary>전체 뱃지 안내</summary><div class="badge-board-legend-list">${legend}</div></details><p class="badge-board-status ${error ? 'is-error' : ''}" role="status" aria-live="polite">${safe(error || (loading ? '우리 반 뱃지를 모으고 있어요.' : '출석번호가 등록되지 않은 친구는 목록 아래에 표시돼요.'))}</p><section class="badge-board-list" aria-label="출석번호 순서 뱃지 목록">${rows}</section></main><footer><span>인성보감</span><a class="class-board-footer-link" href="/">처음 화면</a></footer>`
}

function renderUnavailable(message) {
  app.innerHTML = `<header class="topbar"><a class="brand" href="/">인성보감</a></header>
    <main class="badge-board-main"><section class="key-card">
      <h1>우리 반 뱃지 게시판</h1><p class="editor-hint" role="status">${safe(message)}</p>
      <a class="button button-secondary" href="/">처음 화면으로</a>
    </section></main>`
}

if (!auth) {
  renderUnavailable('Firebase 설정을 확인해 주세요.')
} else onAuthStateChanged(auth, user => {
  stopBoard()
  stopFeatures()
  if (!user) { window.location.replace('/'); return }
  if (isDemoUser(user)) {
    renderUnavailable('우리 반 뱃지 게시판은 일반 학생 계정으로 이용할 수 있어요.')
    return
  }
  let enabled
  renderUnavailable('학급 설정을 확인하고 있어요…')
  stopFeatures = watchClassFeatures(features => {
    if (enabled === features.showBadgeBoard) return
    enabled = features.showBadgeBoard
    stopBoard()
    if (!enabled) {
      renderUnavailable('지금은 선생님이 뱃지 게시판을 닫아 두셨어요.')
      return
    }
    render()
    stopBoard = watchClassBadgeBoard(user, entries => render(entries, { loading: false }), () => {
      render([], { loading: false, error: '게시판을 불러오지 못했어요. 연결 상태를 확인해 주세요.' })
    })
  }, () => {
    stopBoard()
    renderUnavailable('학급 설정을 확인하지 못했어요. 연결 상태를 확인해 주세요.')
  })
}, () => {
  stopBoard()
  stopFeatures()
  renderUnavailable('로그인 상태를 확인하지 못했어요. 처음 화면에서 다시 로그인해 주세요.')
})
