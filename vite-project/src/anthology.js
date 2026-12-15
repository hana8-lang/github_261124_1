import './styles.css'
import './anthology.css'
import './poemDisplay.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isDemoUser } from './firebaseConfig.js'
import { watchClassAnthology } from './anthologyRepository.js'
import { createLocalDemoUser, isLocalDemoSession, isLocalDemoUser } from './localDemo.js'
import { poemDisplayText } from './poemDisplay.js'

const app = document.querySelector('#anthology-app')
const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const state = { user: null, poems: [], visible: [], page: 0, search: '', loading: true, error: '' }
let stopWatching = () => {}
let composingSearch = false

function dateLabel(value) {
  const date = value?.toDate?.()
  return date instanceof Date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(date)
    : ''
}

function render() {
  const term = state.search.trim().toLocaleLowerCase('ko-KR')
  state.visible = state.poems.filter(poem => !term || `${poem.title} ${poem.body} ${poem.studentNumber ?? ''}`.toLocaleLowerCase('ko-KR').includes(term))
  state.page = Math.max(0, Math.min(state.page, state.visible.length - 1))
  const poem = state.visible[state.page]
  const count = state.visible.length
  const image = poem?.imageUrl ? `<figure class="anthology-art"><img src="${safe(poem.imageUrl)}" alt="${safe(poem.title)} 시화" loading="lazy"><figcaption>시와 함께 그린 그림</figcaption></figure>` : ''
  let content = ''
  if (state.loading) content = '<p class="anthology-message">우리 반 시집을 펼치고 있어요…</p>'
  else if (state.error) content = `<p class="anthology-message is-error" role="status">${safe(state.error)}</p>`
  else if (!count) content = `<p class="anthology-message">${term ? '검색한 시를 찾지 못했어요.' : '시집에 모인 시가 아직 없어요.'}</p>`
  else content = `<article class="anthology-page" aria-live="polite" aria-atomic="true">
      <p class="anthology-page-mark">우리 반 시집 · ${String(state.page + 1).padStart(2, '0')}</p>
      <h2>${safe(poem.title || '제목 없는 시')}</h2>
      <p class="anthology-byline">${Number.isInteger(poem.studentNumber) ? `${safe(poem.studentNumber)}번 학생` : '우리 반 친구'}${dateLabel(poem.createdAt) ? ` · ${safe(dateLabel(poem.createdAt))}` : ''}</p>
      ${image}
      <div class="anthology-poem">${safe(poemDisplayText(poem.body))}</div>
      <span class="anthology-flourish" aria-hidden="true">✿</span>
    </article>`
  app.innerHTML = `<header class="topbar"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a><nav class="student-nav"><a href="/student.html">시 노트북</a><a href="/sharedBoard.html">나눔 게시판</a></nav></header>
    <main class="anthology-main"><header class="anthology-heading"><p class="eyebrow">OUR CLASS · POETRY COLLECTION</p><h1>우리 반 시집</h1><p>선생님이 함께 읽기로 고른 시를 한 편씩 천천히 넘겨봐요.</p></header>
      <label class="anthology-search"><span class="sr-only">시 제목, 본문 또는 출석번호로 찾기</span><input type="search" data-search placeholder="시 제목이나 구절을 찾아보기" value="${safe(state.search)}"></label>
      <section class="anthology-book" aria-label="시집 읽기">${content}</section>
      <nav class="anthology-controls" aria-label="시집 페이지 탐색"><button type="button" class="button button-secondary" data-page="previous" ${!count || state.page <= 0 ? 'disabled' : ''}>← 이전 시</button><span class="anthology-page-count" aria-live="polite">${count ? `${state.page + 1} / ${count}` : '0 / 0'}</span><button type="button" class="button button-primary" data-page="next" ${!count || state.page >= count - 1 ? 'disabled' : ''}>다음 시 →</button></nav>
      <p class="anthology-shortcut">키보드의 ← → 방향키로도 페이지를 넘길 수 있어요.</p>
    </main><footer><span>인성보감</span><span>배움과 마음을 모아, 나를 알아가는 시간</span></footer>`
  app.querySelector('.anthology-art img')?.addEventListener('error', event => event.currentTarget.closest('.anthology-art')?.remove())
  const searchInput = app.querySelector('[data-search]')
  searchInput?.addEventListener('compositionstart', () => { composingSearch = true })
  searchInput?.addEventListener('compositionend', event => {
    composingSearch = false
    state.search = event.currentTarget.value
    state.page = 0
    const caret = event.currentTarget.selectionStart
    render()
    const input = app.querySelector('[data-search]')
    input?.focus()
    input?.setSelectionRange(caret, caret)
  })
  searchInput?.addEventListener('input', event => {
    state.search = event.currentTarget.value
    if (composingSearch || event.isComposing) return
    state.page = 0
    const caret = event.currentTarget.selectionStart
    render()
    const input = app.querySelector('[data-search]')
    input?.focus()
    input?.setSelectionRange(caret, caret)
  })
  app.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => {
    state.page += button.dataset.page === 'next' ? 1 : -1
    render()
  }))
}

window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return
  if (event.key === 'ArrowLeft' && state.page > 0) { state.page -= 1; render() }
  if (event.key === 'ArrowRight' && state.page < state.visible.length - 1) { state.page += 1; render() }
})

if (!auth) {
  state.loading = false
  state.error = '로그인한 뒤 우리 반 시집을 읽을 수 있어요.'
  render()
} else onAuthStateChanged(auth, firebaseUser => {
  stopWatching()
  const user = firebaseUser || (isLocalDemoSession() ? createLocalDemoUser() : null)
  state.user = user
  if (!user) { window.location.replace('/'); return }
  if (isDemoUser(user) && !isLocalDemoUser(user)) { window.location.replace('/'); return }
  state.loading = true
  state.error = ''
  render()
  stopWatching = watchClassAnthology(user, poems => {
    state.poems = poems
    state.loading = false
    state.error = ''
    render()
  }, () => {
    state.loading = false
    state.error = '시집을 불러오지 못했어요. 연결 상태를 확인해 주세요.'
    render()
  })
}, () => {
  state.loading = false
  state.error = '로그인 상태를 확인하지 못했어요. 처음 화면으로 돌아가 다시 로그인해 주세요.'
  render()
})

if (!auth && isLocalDemoSession()) {
  state.user = createLocalDemoUser()
  state.loading = true
  state.error = ''
  render()
  stopWatching = watchClassAnthology(state.user, poems => {
    state.poems = poems
    state.loading = false
    state.error = ''
    render()
  }, () => {
    state.loading = false
    state.error = 'Local preview could not be loaded.'
    render()
  })
}
