import './styles.css'
import './badges.css'
import './badgeBoard.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { BADGE_CATALOG, defaultBadgeId, renderBadge } from './badges.js'
import { CLASS_ATTENDANCE_NUMBERS, watchClassBadgeBoard } from './studentRepository.js'

const app = document.querySelector('#badge-board-app')
const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
let unsubscribe = () => {}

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
    if (matching.length) return matching.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '', 'ko'))
    if (!placeholdersLeft) return []
    placeholdersLeft -= 1
    return [{ uid: `empty-${studentNumber}`, studentNumber, displayName: '이름 미등록', badgeIds: [defaultBadgeId], placeholder: true }]
  })
  unnumbered.sort((a, b) => (a.displayName || '이름 미등록').localeCompare(b.displayName || '이름 미등록', 'ko'))
  return [...roster, ...unnumbered]
}

function render(entries = [], { loading = true, error = '' } = {}) {
  const legend = BADGE_CATALOG.map(badge => renderBadge(badge.id, { compact: true })).join('')
  const rows = orderedEntries(entries).map(entry => {
    const badges = (entry.badgeIds || [defaultBadgeId]).map(id => renderBadge(id)).join('')
    return `<article class="badge-board-row${entry.placeholder ? ' is-placeholder' : ''}"><span class="badge-board-number">${entry.studentNumber ? `${safe(entry.studentNumber)}번` : '번호 미등록'}</span><strong class="badge-board-name">${safe(entry.displayName || '이름 미등록')}</strong><div class="badge-board-shelf" aria-label="${safe(entry.displayName || '학생')} 보유 뱃지">${badges}</div></article>`
  }).join('')
  app.innerHTML = `<header class="topbar"><a class="brand" href="/">인성보감</a><nav class="student-nav"><a href="/student.html">시 노트북</a><a href="/mypage.html">마이페이지</a></nav></header><main class="badge-board-main"><header class="badge-board-heading"><p class="eyebrow">OUR CLASS</p><h1>우리 반 뱃지 게시판</h1><p>친구들의 뱃지를 출석번호 순서로 살펴봐요.</p></header><details class="badge-board-legend"><summary>전체 뱃지 안내</summary><div class="badge-board-legend-list">${legend}</div></details><p class="badge-board-status ${error ? 'is-error' : ''}" role="status" aria-live="polite">${safe(error || (loading ? '우리 반 뱃지를 모으고 있어요.' : '출석번호가 등록되지 않은 친구는 목록 아래에 표시돼요.'))}</p><section class="badge-board-list" aria-label="출석번호 순서 뱃지 목록">${rows}</section></main><footer><span>인성보감</span><a class="class-board-footer-link" href="/">처음 화면</a></footer>`
}

if (!auth) {
  render([], { loading: false, error: 'Firebase 설정을 확인해 주세요.' })
} else onAuthStateChanged(auth, user => {
  unsubscribe()
  if (!user) { window.location.replace('/'); return }
  render()
  unsubscribe = watchClassBadgeBoard(user, entries => render(entries, { loading: false }), () => {
    render([], { loading: false, error: '게시판을 불러오지 못했어요. 연결 상태를 확인해 주세요.' })
  })
})
