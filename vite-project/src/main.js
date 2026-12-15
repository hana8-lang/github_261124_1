import './styles.css'
import './badges.css'
import './poem.css'
import './poemExplorer.css'
import './poemRankings.css'
import './writerQuiz.css'
import './studentPlayful.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, DEMO_STUDENT_NAME, isDemoUser } from './firebaseConfig.js'
import { studentLabel } from './accountIdentity.js'
import { ensureStudentProfile, firebaseErrorMessage, getMyWriterType, saveWriterType, saveActivity, saveWageEntry, watchMyActivities, watchMyBadge, watchWageEntries } from './studentRepository.js'
import { WRITER_QUESTIONS, WRITER_RESULTS, writerTypeFromAnswers } from './writerType.js'
import { setupDrawingCanvas } from './drawingCanvas.js'
import { renderBadge, studentBadgeIds } from './badges.js'
import { inspectPoemForReview } from './contentReview.js'
import { basicPoemDirection, poemHelperName, poemNotebookFields, poemQuestionGuide, readPoemBrainstormContext } from './poemBrainstorm.js'
import { classFeatureDefaults, watchClassFeatures } from './classFeatures.js'
import { poemSpaceForScene, poemSpaceLabels } from './poemExplorerThemes.js'
import { poemMetaphorHint, poemMetaphorLine, poemMetaphorNudge } from './poemMetaphor.js'
import { poemCardIllustration } from './poemCardIllustrations.js'
import { isOriginalPoem, poemRankBadges, rankingForPoem } from './poemRankings.js'
import { setPoemRank, watchMyPoemRankings } from './poemRankRepository.js'
import { activityDrawingUrl } from './activityDrawing.js'
import { preparePoemArtwork } from './poemArtwork.js'
import { clearLocalDemoSession, createLocalDemoUser, getLocalDemoPoemRanks, isLocalDemoSession, isLocalDemoUser } from './localDemo.js'

const categories = {
  character: { label: '인성보감', icon: '♡', title: '오늘의 배움과 마음 다짐', hint: '오늘 새롭게 배운 것과 내일 실천하고 싶은 마음을 적어봐요.', fields: [['learning', '오늘의 배움', '오늘 새롭게 알게 된 것이나 기억에 남는 배움은 무엇인가요?', 'textarea'], ['promise', '마음 다짐', '내일 내가 해보고 싶은 작은 다짐을 적어봐요.', 'textarea']], art: '오늘의 마음 그림' },
  diary: { label: '일기', icon: '✎', title: '오늘의 일기', hint: '오늘을 떠올리며 기억하고 싶은 장면을 적어봐요.', fields: [['title', '일기 제목', '오늘 하루를 한마디로 표현한다면?', 'text'], ['body', '일기', '오늘 있었던 일과 그때의 마음을 자유롭게 적어봐요.', 'textarea']], art: '오늘의 장면 그림' },
  poem: { label: '시모음', icon: '❋', title: '나의 시 한 편', hint: '오늘의 느낌을 나만의 말과 리듬으로 담아봐요.', fields: [['title', '시 제목', '시의 제목을 지어봐요.', 'text'], ['body', '시', '짧은 시도 좋아요. 마음에 떠오르는 말을 적어봐요.', 'textarea']], art: '나의 시화' },
  review: { label: '복습공책', icon: '▤', title: '오늘 배운 것 복습하기', hint: '오늘 배운 내용을 다시 정리하고, 개념을 그림으로 나타내봐요.', fields: [['subject', '과목', '예: 과학', 'text'], ['unit', '단원명', '예: 식물의 한살이', 'text'], ['body', '배운 내용·어휘', '핵심 내용과 새로 배운 낱말을 정리해봐요.', 'textarea']], art: '개념 그림' },
}

const app = document.querySelector('#student-app')
const koreanDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const todayInKorea = () => koreanDate.format(new Date())
const state = {
  view: 'choose', category: 'character', key: '', messages: [], exchanges: 0, busy: false,
  user: null, authReady: false, session: 0, saving: false,
  writerType: null, writerQuizOpen: false, writerQuizQuestion: 0, writerQuizAnswers: [], writerQuizSaving: false, writerQuizError: '',
  wages: [], wagesLoading: true, wagesError: '', wagesFromCache: false, wageMessage: '',
  wageDraft: null, wageId: null, wageCreatedAt: null, wageReturnView: 'choose',
  activityDraft: null, activityId: null, activityCreatedAt: null,
  poemCards: null, poemNotebook: {}, poemBrainstorm: null, poemDraft: { title: '', body: '' }, poemRecords: [],
  poemMetaphorItems: [], poemMetaphorPending: '', poemMetaphorNotice: '', poemSceneBadgeToast: false,
  poemRecordsLoading: false, poemRecordsError: '', poemRecordsLoaded: false,
  poemRanks: null, poemRanksLoading: false, poemRanksError: '', poemRankSaving: false, poemArchiveMode: 'all',
  poemArchiveNotice: '', poemArchiveError: false, editingPoem: null, poemArtwork: null, poemArtworkLoading: false, poemArtworkError: '',
  poemHelperError: '', poemApiKeyDraft: '', poemHelperOpen: false,
  poemMode: 'creation', scrapDraft: { title: '', author: '', sourceTitle: '', sourcePage: '', body: '', favoriteQuote: '', reflection: '' },
  activityDate: todayInKorea(),
}
let canvasController = null
let poemExplorerController = null
let poemBrainstormRequest = null
let classFeatures = null
let stopWageListener = () => {}
let stopBadgeListener = () => {}
let stopPoemListener = () => {}
let stopPoemRankListener = () => {}
let artworkRevision = 0
const safe = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function shell(content) {
  poemExplorerController?.abort()
  poemExplorerController = null
  canvasController?.dispose()
  canvasController = null
  stopBadgeListener()
  const studentName = isDemoUser(state.user) ? `${DEMO_STUDENT_NAME} · 발표용` : studentLabel(state.user)
  app.innerHTML = `<header class="topbar"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a><nav class="student-nav">${state.user ? `<span class="student-user">${safe(studentName)}</span>` : ''}<a href="/">처음 화면</a>${state.user ? '<a href="/sharedBoard.html">나눔 게시판</a><a href="/anthology.html">우리 반 시집</a><button type="button" class="text-nav" data-action="wage">주급기입장 <span aria-hidden="true">→</span></button>' : ''}</nav></header><main class="student-main">${content}</main><footer><span>인성보감</span><span>오늘의 배움과 마음을 기록해요</span></footer>`
  if (state.user && ['choose', 'poem-choice'].includes(state.view)) {
    const intro = app.querySelector('.student-intro') || app.querySelector('.student-main')
    if (intro) intro.insertAdjacentHTML('afterbegin', `<div class="writer-quiz-entry"><button type="button" class="writer-quiz-launch" data-action="writer-quiz-open">나는 어떤 시인일까?</button>${WRITER_RESULTS[state.writerType] ? `<span class="writer-quiz-nickname">${safe(WRITER_RESULTS[state.writerType].nickname)}</span>` : ''}</div>`)
    if (state.writerQuizOpen) app.querySelector('.student-main')?.insertAdjacentHTML('afterbegin', renderWriterQuiz())
  }
  if (state.user) {
    const userLabel = app.querySelector('.student-user')
    const profile = document.createElement('a')
    profile.href = '/mypage.html'
    profile.className = 'student-user profile-link'
    profile.textContent = isLocalDemoUser(state.user) ? createLocalDemoUser().displayName : userLabel.textContent
    const badgeShelf = document.createElement('span')
    badgeShelf.className = 'header-badges'
    profile.append(badgeShelf)
    userLabel.replaceWith(profile)
    stopBadgeListener = watchMyBadge(state.user, badge => {
      badgeShelf.innerHTML = studentBadgeIds(badge).map(id => renderBadge(id, { compact: true })).join('')
    }, error => console.error('Badge lookup failed:', error))
    if (!isDemoUser(state.user)) {
      const rolesLink = document.createElement('a')
      rolesLink.href = '/roles.html'
      rolesLink.textContent = '1인 1역'
      app.querySelector('.student-nav').append(rolesLink)
    }
  }
}

function renderAuthNotice(message) {
  shell(`<section class="key-card"><p class="eyebrow">MY LEARNING JOURNAL</p><h1>나의 기록을<br><span>안전하게 모아요.</span></h1><p class="editor-hint" role="status">${safe(message)}</p><a class="button button-primary" href="/">처음 화면으로 가기 →</a></section>`)
}

function renderWriterQuiz() {
  if (!state.writerQuizOpen) return ''
  const result = WRITER_RESULTS[state.writerType]
  const question = WRITER_QUESTIONS[state.writerQuizQuestion]
  const content = question
    ? `<p class="eyebrow">${state.writerQuizQuestion + 1} / ${WRITER_QUESTIONS.length}</p><h2 id="writer-quiz-title">${safe(question.question)}</h2><div class="writer-quiz-answers">${question.answers.map(([type, answer]) => `<button type="button" class="writer-quiz-answer" data-writer-answer="${type}">${safe(answer)}</button>`).join('')}</div><button type="button" class="writer-quiz-skip" data-action="writer-quiz-close">건너뛰고 활동 시작하기</button>`
    : `<p class="eyebrow">오늘의 시인 별명</p><h2 id="writer-quiz-title">${safe(result?.nickname || '')}</h2><p class="writer-quiz-description">${safe(result?.description || '')}</p>${state.writerQuizSaving ? '<p role="status">결과를 저장하고 있어요…</p>' : ''}${state.writerQuizError ? `<p class="writer-quiz-error" role="status">${safe(state.writerQuizError)}</p><button type="button" class="writer-quiz-answer" data-action="writer-quiz-retry">결과 다시 저장하기</button>` : ''}<button type="button" class="button button-primary" data-action="writer-quiz-close">활동 고르기</button>`
  return `<div class="writer-quiz-backdrop" data-writer-backdrop><section class="writer-quiz-modal" role="dialog" aria-modal="true" aria-labelledby="writer-quiz-title"><button type="button" class="writer-quiz-close" data-action="writer-quiz-close" aria-label="닫기">×</button>${content}</section></div>`
}

function renderChoose() {
  shell(`<section class="student-intro"><p class="eyebrow">TODAY'S JOURNAL</p><h1>오늘은 무엇을<br><span>기록해 볼까요?</span></h1><p>하고 싶은 활동을 골라 시작해요. 먼저 다정한 챗봇과 오늘을 돌아보고, 글과 그림으로 마음을 남겨요.</p></section>
    <section class="category-grid" aria-label="활동 카테고리">${Object.entries(categories).map(([id, item]) => `<button class="category-card ${state.category === id ? 'selected' : ''}" data-category="${id}" type="button"><span class="category-symbol">${item.icon}</span><span class="category-name">${item.label}</span><span class="category-hint">${item.hint}</span><span class="category-arrow" aria-hidden="true">→</span></button>`).join('')}</section>
    <section class="start-panel"><div><p class="step-number">오늘 선택한 활동</p><h2>${categories[state.category].label}</h2><p>챗봇과 이야기한 뒤 글쓰기와 그림 그리기로 이어져요.</p></div><button class="button button-primary" data-action="prepare" type="button">활동 준비하기 <span aria-hidden="true">→</span></button></section>`)
}

const poemCardOptions = {
  scene: ['비 오는 운동장', '햇살이 머무는 창가', '하굣길 골목', '바람 부는 언덕', '조용한 도서관'],
  mood: ['조금 설레는 마음', '괜찮아지는 마음', '그리운 마음', '용기 내는 마음', '포근한 마음'],
  object: ['젖은 우산', '작은 돌멩이', '연필 끝', '따뜻한 컵', '접힌 종이배'],
}
const poemCardLabels = { scene: '장면', mood: '마음', object: '사물' }

function ensurePoemStudio() {
  if (state.poemCards) return
  state.poemCards = Object.fromEntries(Object.entries(poemCardOptions).map(([key, options]) => [key, {
    value: options[Math.floor(Math.random() * options.length)], selectedValue: null,
  }]))
  state.poemCards.collectedIds = new Set()
  state.poemNotebook = Object.fromEntries(poemNotebookFields.map(([key]) => [key, '']))
  state.poemBrainstorm = { field: null, skipped: new Set(), direction: '', basicMode: false }
  state.poemDraft = { title: '', body: '' }
}

function poemStepper(active) {
  const steps = [['poem-cards', '시상 카드'], ['poem-notebook', '시 수첩'], ['poem-write', '시 쓰기'], ['poem-art', '시화']]
  return `<nav class="poem-stepper" aria-label="시 짓는 공책 단계">${steps.map(([id, label]) => `<span class="${active === id ? 'is-current' : ''}">${label}</span>`).join('')}</nav>`
}

function poemFrame(active, content) {
  shell(`<section class="poem-stage">${poemStepper(active)}${content}</section>`)
}

function renderPoemChoice() {
  poemFrame('', `<header class="poem-stage-heading poem-choice-heading">
      <div><p class="eyebrow">POEM NOTEBOOK</p><h1>오늘은 어떤 시를 만나 볼까요?</h1><p>전에 쓴 시를 다시 읽거나, 새 장면에서 나만의 시를 시작해요.</p></div>
      <img class="poem-choice-illustration" src="/images/poetry-books.png" width="560" height="287" alt="" decoding="async">
    </header>
    <div class="poem-choice-grid"><article class="poem-choice-card"><span class="poem-ornament" aria-hidden="true">▤</span><h2>기존 시</h2><p>좋아하는 시를 옮겨 적고, 마음에 남은 구절과 생각을 기록해요.</p><button class="button button-secondary" type="button" data-action="poem-scrap">시 스크랩하기</button><button class="link-button poem-archive-link" type="button" data-action="existing-poems">내가 모은 시 보기</button></article>
    <article class="poem-choice-card"><span class="poem-ornament warm" aria-hidden="true">✿</span><h2>창작 시</h2><p>시상 카드와 감각 수첩을 따라가며 새 시를 지어요.</p><button class="button button-primary" type="button" data-action="new-poem">새 시 짓기</button><button class="link-button poem-archive-link" type="button" data-action="existing-poems">내 시와 베스트 순위 보기</button></article></div>
    <div class="poem-stage-actions"><button class="link-button" type="button" data-action="choose">다른 활동 보기</button><a class="link-button" href="/mypage.html">마이페이지</a></div>`)
}

function renderExistingPoems() {
  const anthology = state.poemArchiveMode === 'anthology'
  const getRank = record => isOriginalPoem(record) ? rankingForPoem(state.poemRanks, record.id) : null
  let cards = state.poemRecords.filter(record => record.category === 'poem')
  if (anthology) cards = cards.filter(record => getRank(record)?.anthologyEligible)
    .sort((a, b) => getRank(a).bestRank - getRank(b).bestRank)
  const content = state.poemRecordsLoading
    ? '<div class="poem-existing-loading">시를 모아오고 있어요.</div>'
    : state.poemRecordsError
      ? `<p class="poem-error" role="status">${safe(state.poemRecordsError)} <button type="button" class="link-button" data-action="existing-poems">다시 불러오기</button></p>`
      : cards.length ? `<div class="poem-existing-list">${cards.map(record => {
        const title = record.fields?.title || record.title || '나의 시'
        const date = record.createdAt?.toDate?.() || new Date(record.clientCreatedAt || '')
        const dateText = Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(date)
        const rank = getRank(record)
        const drawing = activityDrawingUrl(record.drawing)
        return `<article class="poem-existing-card"><p class="eyebrow">${safe(dateText)}</p>
          <div class="poem-ranked-title"><h3>${safe(title)}</h3>${poemRankBadges(rank)}${record.pass === true ? '<span class="poem-rank-badge anthology-badge">PASS</span>' : ''}</div>
          <p>${safe(record.fields?.body || '')}</p>
          ${drawing ? `<img src="${safe(drawing)}" alt="${safe(title)} 시화" loading="lazy">` : ''}
          ${isOriginalPoem(record) ? `<div class="poem-rank-controls">
            <label><span>베스트 순위</span><select data-rank-poem="${safe(record.id)}" aria-label="${safe(title)} 베스트 순위" ${!state.poemRanks || state.poemRankSaving ? 'disabled' : ''}>
              <option value="">선택 해제</option>
              ${[1, 2, 3].map(value => `<option value="${value}" ${rank?.bestRank === value ? 'selected' : ''}>베스트 ${value}위</option>`).join('')}
            </select></label><button type="button" class="button button-secondary" data-action="edit-poem" data-poem-id="${safe(record.id)}">시와 시화 수정</button>
          </div>` : ''}
        </article>`
      }).join('')}</div>` : `<div class="empty-state"><p>${anthology ? '내가 쓴 시에 베스트 1위나 2위를 매기면 여기에 모여요.' : '아직 저장한 시가 없어요.'}</p></div>`
  const notice = state.poemArchiveNotice || state.poemRanksError || (state.poemRanksLoading ? '순위를 불러오고 있어요…' : '')
  poemFrame('', `<header class="poem-stage-heading"><h1>내가 써 온 시</h1><p>내가 지은 시에 베스트 순위를 매길 수 있어요. 1위와 2위는 문집 후보로 모여요.</p></header>
    <nav class="poem-archive-views" aria-label="시 목록 보기">
      <button type="button" class="tool-button" data-action="poem-archive-mode" data-mode="all" aria-pressed="${!anthology}">모든 시</button>
      <button type="button" class="tool-button" data-action="poem-archive-mode" data-mode="anthology" aria-pressed="${anthology}">문집 후보 보기</button>
    </nav>
    <div id="poem-archive-status" class="save-status ${state.poemArchiveError || state.poemRanksError ? 'is-error' : ''}" role="status">${safe(notice)}
      ${state.poemRanksError ? '<button type="button" class="link-button" data-action="poem-rank-retry">순위 다시 불러오기</button>' : ''}</div>
    ${content}<div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-choice">시 고르기로 돌아가기</button><button class="button button-primary" type="button" data-action="new-poem">새 시 짓기</button></div>`)
}

function openPoemArchive() {
  state.view = 'poem-existing'
  loadPoemRecords()
  loadPoemRankings()
  renderExistingPoems()
}

function loadPoemRankings() {
  if (state.poemRanks || state.poemRanksLoading) return
  if (isLocalDemoUser(state.user)) {
    state.poemRanks = getLocalDemoPoemRanks() || { first: null, second: null, third: null }
    state.poemRanksLoading = false
    if (state.view === 'poem-existing') renderExistingPoems()
    return
  }
  stopPoemRankListener()
  const session = state.session
  state.poemRanksLoading = true
  state.poemRanksError = ''
  const onError = error => {
    if (session !== state.session) return
    state.poemRanks = null
    state.poemRanksLoading = false
    state.poemRanksError = firebaseErrorMessage(error)
    if (state.view === 'poem-existing') renderExistingPoems()
  }
  try {
    stopPoemRankListener = watchMyPoemRankings(state.user, ranks => {
      if (session !== state.session) return
      state.poemRanks = ranks
      state.poemRanksLoading = false
      state.poemRanksError = ''
      if (state.view === 'poem-existing') renderExistingPoems()
    }, onError)
  } catch (error) { onError(error) }
}

async function changePoemRank(poemId, rank) {
  if (!state.poemRanks || state.poemRankSaving || state.view !== 'poem-existing') return
  const session = state.session
  const previous = state.poemRanks
  state.poemRankSaving = true
  state.poemArchiveNotice = '순위를 저장하고 있어요…'
  state.poemArchiveError = false
  renderExistingPoems()
  try {
    const next = await setPoemRank(state.user, poemId, rank)
    if (session !== state.session) return
    if (state.poemRanks === previous) state.poemRanks = next
    state.poemArchiveNotice = rank === null ? '베스트 선택을 해제했어요.' : `베스트 ${rank}위로 저장했어요.`
  } catch (error) {
    if (session !== state.session) return
    state.poemArchiveNotice = firebaseErrorMessage(error)
    state.poemArchiveError = true
  } finally {
    if (session === state.session) {
      state.poemRankSaving = false
      if (state.view === 'poem-existing') {
        renderExistingPoems()
        const control = [...app.querySelectorAll('[data-rank-poem]')].find(item => item.dataset.rankPoem === poemId)
        control?.focus({ preventScroll: true })
      }
    }
  }
}
function updatePoemRecordsView() {
  if (state.view === 'poem-existing') renderExistingPoems()
  if (state.view === 'poem-cards') renderPoemDiary()
}

function loadPoemRecords() {
  if (state.poemRecordsLoading || state.poemRecordsLoaded) return
  stopPoemListener()
  state.poemRecordsLoading = true
  state.poemRecordsError = ''
  let active = true
  const onError = error => {
    if (!active) return
    state.poemRecordsLoading = false
    state.poemRecordsLoaded = false
    state.poemRecordsError = firebaseErrorMessage(error) || '기록을 불러오지 못했어요.'
    updatePoemRecordsView()
  }
  try {
    const stop = watchMyActivities(state.user, records => {
      if (!active) return
      state.poemRecords = records
      state.poemRecordsLoading = false
      state.poemRecordsLoaded = true
      state.poemRecordsError = ''
      updatePoemRecordsView()
    }, onError)
    stopPoemListener = () => { active = false; stop() }
  } catch (error) {
    onError(error)
  }
}

function latestPoemDiary() {
  const today = todayInKorea()
  return state.poemRecords
    .filter(record => record.category === 'diary' || record.categoryLabel === '일기')
    .map(record => {
      const title = [record.fields?.title, record.title].find(value => typeof value === 'string' && value.trim())?.trim()
      const body = typeof record.fields?.body === 'string' ? record.fields.body.trim() : ''
      const savedAt = record.createdAt?.toDate?.() || new Date(record.clientCreatedAt || '')
      const time = savedAt.getTime()
      const day = /^\d{4}-\d{2}-\d{2}$/.test(record.activityDate || '') ? record.activityDate
        : Number.isFinite(time) ? koreanDate.format(savedAt) : ''
      return { id: record.id, title, body, day, time: Number.isFinite(time) ? time : 0 }
    })
    .filter(diary => diary.title || diary.body)
    .sort((a, b) => Number(b.day === today) - Number(a.day === today) || b.day.localeCompare(a.day) || b.time - a.time)[0]
}

function diaryExcerpt(diary) {
  const characters = Array.from((diary.body || diary.title).replace(/\s+/g, ' '))
  return characters.length > 120 ? `${characters.slice(0, 120).join('')}…` : characters.join('')
}

function renderPoemDiary() {
  const panel = app.querySelector('#poem-diary')
  if (!panel) return
  panel.hidden = !classFeatures?.showRecentDiary
  if (panel.hidden) return

  if (state.poemRecordsLoading || state.poemRecordsError) {
    panel.innerHTML = `<h3 id="poem-diary-heading">일기에서 시상 찾기</h3>
      <p role="status">${state.poemRecordsError ? '일기를 불러오지 못했어요.' : '내 일기를 불러오고 있어요…'}</p>
      ${state.poemRecordsError ? '<button class="tool-button" type="button" data-action="poem-diary-retry">다시 불러오기</button>' : ''}`
    return
  }
  const diary = latestPoemDiary()
  if (!diary) {
    panel.innerHTML = '<h3 id="poem-diary-heading">일기에서 시상 찾기</h3><p>다른 활동에서 일기를 쓰면 여기에서 참고할 수 있어요.</p>'
    return
  }

  panel.innerHTML = `<div class="poem-diary-bar">
    <div>
      <h3 id="poem-diary-heading">${diary.day === todayInKorea() ? '오늘 쓴 일기' : '최근에 쓴 일기'}</h3>
      ${diary.day ? `<time datetime="${safe(diary.day)}">${safe(diary.day)}</time>` : ''}
    </div>
    <button class="tool-button" type="button" data-action="poem-diary-use" data-diary-id="${safe(diary.id)}">자유 시상에 담기</button>
  </div>
  ${diary.title && diary.body ? `<strong>${safe(diary.title)}</strong>` : ''}
  <p>${safe(diaryExcerpt(diary))}</p>
  <p id="poem-diary-status" role="status"></p>`
}

function setPoemFreePrompt(value) {
  if ((state.poemCards.free || '') === value) return
  state.poemCards.free = value
  state.poemBrainstorm.field = null
  state.poemBrainstorm.direction = ''
}

function poemExplorerSummary() {
  const count = state.poemCards.collectedIds.size
  return count ? `이 초안에서 모은 소재 ${count}개` : ''
}

function updatePoemExplorerRecommendation(scene) {
  const { themeId, rainy } = poemSpaceForScene(scene)
  const title = poemSpaceLabels[themeId]
  const guide = app.querySelector('#poem-explorer-guide')
  guide.textContent = themeId === 'playground'
    ? `‘${scene}’ 속 사물에 다가가 비유 씨앗과 마음 질문을 만나 보세요.`
    : `‘${scene}’의 분위기를 떠올리며 ${title}의 비유 씨앗을 찾아보세요.`

  const recommended = app.querySelector('#poem-explorer-recommended')
  recommended.dataset.exploreTheme = themeId
  recommended.dataset.exploreWeather = rainy ? 'rain' : 'clear'
  recommended.textContent = `${title} 둘러보기`
  for (const option of app.querySelectorAll('.poem-explorer-options [data-explore-theme]')) {
    option.hidden = option.dataset.exploreTheme === themeId
  }
}

async function explorePoemSpace(theme, rainy) {
  if (poemExplorerController) return
  const draft = state.poemCards
  const status = app.querySelector('#poem-explorer-status')
  const controller = new AbortController()
  const { signal } = controller
  poemExplorerController = controller
  status.classList.remove('is-error')
  status.textContent = '공간을 준비하고 있어요…'

  try {
    const { openPoemExplorer } = await import('./poemExplorer.js')
    if (signal.aborted) return
    const items = await openPoemExplorer(theme, { signal, rainy, writerType: state.writerType })
    if (signal.aborted || state.poemCards !== draft) return
    status.textContent = poemExplorerSummary()
    if (!items.length) return

    const launchItem = items.find(item => item.launch)
    const words = items.filter(item => item.kind === 'word' && !item.launch).map(item => item.text)
    const launchMaterial = launchItem ? [`시적 시간대 · ${launchItem.launch.lens}`, `비유 씨앗 · ${launchItem.launch.seed}`, launchItem.launch.line].join('\n') : ''
    const writtenLines = items.filter(item => item.line && !item.launch).map(item => `${item.text} · 내 한 줄: ${item.line}`)
    const material = [...(words.length ? [words.join(', ')] : []), ...writtenLines, launchMaterial].filter(Boolean).join('\n')
    const field = app.querySelector('#poem-free-prompt')
    if (field.value && !field.value.endsWith('\n')) field.value += '\n'
    field.value += material
    setPoemFreePrompt(field.value)
    for (const { id } of items) draft.collectedIds.add(id)
    for (const item of items) {
      if (!state.poemMetaphorItems.some(saved => saved.id === item.id)) state.poemMetaphorItems.push(item)
    }
    renderPoemMetaphorLauncher()
    status.textContent = `말씨앗 ${items.length}개를 재료함에 담았어요. ${poemExplorerSummary()}`
    if (launchItem) {
      state.poemSceneBadgeToast = true
      const current = state.poemDraft.body
      state.poemDraft.body = current ? `${current}${current.endsWith('\n') ? '' : '\n'}${launchItem.launch.line}` : launchItem.launch.line
      state.poemMetaphorPending = `시적 시간대: ${launchItem.launch.lens}\n비유 씨앗: ${launchItem.launch.seed}\n내 한 줄: ${launchItem.launch.line}\n마음 질문: ${launchItem.launch.question}\n\n이 장면과 내 한 줄을 바탕으로, 답을 대신 쓰지 말고 내가 시를 이어 쓸 수 있도록 생각을 여는 질문을 해 줘.`
      state.poemMetaphorNotice = `‘${launchItem.launch.lens}’의 비유 씨앗과 한 줄을 시 쓰기·책책이 화면으로 가져왔어요.`
      state.poemHelperOpen = true
      state.view = 'poem-write'
      render()
      app.querySelector('#poem-body')?.focus({ preventScroll: true })
    }
  } catch {
    if (signal.aborted) return
    status.classList.add('is-error')
    status.textContent = '3D 공간을 열 수 없어요. 자유 시상에 떠오르는 장면을 적어 보세요.'
  } finally {
    if (poemExplorerController === controller) poemExplorerController = null
  }
}

function poemCardContext() {
  const cards = state.poemCards || {}
  const keys = Object.keys(poemCardLabels)
  const hasSelection = keys.some(key => cards[key]?.selectedValue)
  const values = Object.fromEntries(keys.map(key => [
    key, (hasSelection ? cards[key]?.selectedValue : cards[key]?.value) || '',
  ]))
  return { ...values, free: cards.free || '', hasSelection }
}

function updatePoemCard(button) {
  const key = button.dataset.selectCard
  const { value, selectedValue } = state.poemCards[key]
  const selected = selectedValue === value
  const card = button.closest('.poem-prompt-card')
  const candidate = card.querySelector('.poem-prompt-value')
  const status = card.querySelector('.poem-prompt-status')
  card.classList.toggle('is-selected', selected)
  button.setAttribute('aria-label', `${poemCardLabels[key]} 카드 · ${value}`)
  button.setAttribute('aria-pressed', String(selected))
  const illustration = card.querySelector('.poem-prompt-illustration')
  if (candidate.textContent !== value || !illustration.firstElementChild) {
    candidate.textContent = value
    illustration.innerHTML = poemCardIllustration(key, value)
  }
  status.textContent = selected ? '선택됨' : selectedValue ? `고른 후보 · ${selectedValue}` : ''
  if (key === 'scene') updatePoemExplorerRecommendation(value)
}

function renderPoemCards() {
  ensurePoemStudio()
  const cardRows = Object.entries(poemCardLabels).map(([key, label]) => `<article class="poem-prompt-card">
      <button class="poem-prompt-select" type="button" data-select-card="${key}"></button>
      <header class="poem-prompt-heading">
        <h3>${label}</h3>
        <div class="poem-prompt-navigation">
          <button class="tool-button" type="button" data-seed-card="${key}" data-card-step="-1" aria-label="${label} 이전 후보">←</button>
          <button class="tool-button" type="button" data-seed-card="${key}" data-card-step="1" aria-label="${label} 다음 후보">→</button>
        </div>
      </header>
      <div class="poem-prompt-illustration" aria-hidden="true"></div>
      <div class="poem-prompt-value" aria-live="polite"></div>
      <span class="poem-prompt-status"></span>
    </article>`).join('')
  poemFrame('poem-cards', `<header class="poem-stage-heading"><p class="eyebrow">01 · POEM SEEDS</p><h1>시상 카드를 펼쳐 봐요</h1><p>화살표로 카드를 살펴보고, 마음에 드는 카드를 클릭해 골라 보세요.</p></header>
    <section class="poem-work-card">
      <div class="poem-prompts">${cardRows}</div>
      <section id="poem-diary" class="poem-diary" aria-labelledby="poem-diary-heading"></section>
      <section class="poem-metaphor-launcher" aria-labelledby="poem-metaphor-heading">
        <div class="poem-metaphor-launcher-heading"><div><p class="eyebrow">METAPHOR LAUNCHER</p><h3 id="poem-metaphor-heading">비유 발사대</h3></div><p>${safe(poemMetaphorNudge(state.writerType))}</p></div>
        <div class="poem-metaphor-items" id="poem-metaphor-items">${poemMetaphorItemsMarkup()}</div>
        <p class="poem-metaphor-notice" role="status">${safe(state.poemMetaphorNotice)}</p>
      </section>
      <section class="poem-explorer-entry" aria-labelledby="poem-explorer-heading">
        <div>
          <h3 id="poem-explorer-heading">공간에서 시상 찾기</h3>
          <p id="poem-explorer-guide"></p>
        </div>
        <div class="poem-explorer-choices">
          <button id="poem-explorer-recommended" type="button" class="button button-primary" data-action="poem-explore" aria-describedby="poem-explorer-guide"></button>
          <details class="poem-explorer-alternatives">
            <summary>다른 공간</summary>
            <div class="poem-explorer-options">${Object.entries(poemSpaceLabels).map(([theme, title]) =>
              `<button type="button" class="button button-secondary" data-action="poem-explore" data-explore-theme="${theme}">${title} 둘러보기</button>`,
            ).join('')}</div>
          </details>
        </div>
        <p id="poem-explorer-status" role="status">${poemExplorerSummary()}</p>
      </section>
      <label class="poem-free-prompt">나만의 자유 시상<textarea id="poem-free-prompt" placeholder="카드에 없는 장면이나 단어를 더 적어도 좋아요.">${safe(state.poemCards.free || '')}</textarea></label>
      <div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-choice">뒤로</button><button class="button button-primary" type="button" data-action="poem-notebook">시 수첩 펼치기 →</button></div>
    </section>`)
  app.querySelectorAll('[data-select-card]').forEach(updatePoemCard)
  if (classFeatures?.showRecentDiary) loadPoemRecords()
  renderPoemDiary()
}

function poemMetaphorItemsMarkup() {
  const items = state.poemMetaphorItems.filter(item => item.kind === 'word')
  if (!items.length) return '<p class="poem-metaphor-empty">3D 공간에서 시어를 모으면, 한 줄이나 책책이 질문의 시작으로 보낼 수 있어요.</p>'
  return items.map(item => `<article class="poem-metaphor-item"><strong>${safe(item.text)}</strong><p>${safe(item.hint || poemMetaphorHint(item))}</p><div><button type="button" class="button button-secondary" data-metaphor-send="poem" data-metaphor-id="${safe(item.id)}">시 쓰기로 보내기</button><button type="button" class="button button-secondary" data-metaphor-send="bookbook" data-metaphor-id="${safe(item.id)}">책책이 질문 초안</button></div></article>`).join('')
}

function renderPoemMetaphorLauncher() {
  const list = app.querySelector('#poem-metaphor-items')
  if (list) list.innerHTML = poemMetaphorItemsMarkup()
  const notice = app.querySelector('.poem-metaphor-notice')
  if (notice) notice.textContent = state.poemMetaphorNotice
}

function rememberPoemNotebook() {
  const form = app.querySelector('#poem-notebook-form')
  if (form) state.poemNotebook = { ...state.poemNotebook, ...Object.fromEntries(new FormData(form)) }
}

function nextPoemQuestion() {
  return poemNotebookFields.find(([id]) => !state.poemNotebook[id].trim() && !state.poemBrainstorm.skipped.has(id))
}

function hasPoemNotes() {
  return Object.values(state.poemNotebook).some(note => note.trim())
}

function poemBrainstormContext() {
  const { scene, mood: feeling, object, free: freeSeed, hasSelection } = poemCardContext()
  return readPoemBrainstormContext({ scene, feeling, object, freeSeed, hasSelection, notes: state.poemNotebook })
}

function recordPoemNotebookMessage(role, text, kind = 'chat') {
  state.messages.push({ role, text, stage: 'notebook', kind })
}

function poemHelperAvatar(size = 'message') {
  return `<span class="poem-helper-avatar poem-helper-avatar-${size}" aria-hidden="true">
    <span class="poem-helper-avatar-fallback">책</span>
    <img src="/images/chaekchaek.png" alt="" width="60" height="60" loading="lazy" decoding="async">
  </span>`
}

function poemHelperMessage({ role, text }, typing = false) {
  const assistant = role === 'assistant'
  const bubble = `<div class="message ${assistant ? 'bot-message' : 'user-message'}">
    <span class="message-name">${assistant ? poemHelperName : '나'}</span>
    <p${typing ? ' class="typing"' : ''}>${safe(text)}</p>
  </div>`
  return assistant ? `<div class="poem-helper-message">${poemHelperAvatar()}${bubble}</div>` : bubble
}

function renderPoemBrainstorm(focus = false) {
  const panel = app.querySelector('#poem-brainstorm')
  if (!panel) return
  panel.hidden = !classFeatures?.enablePoemHelper
  if (panel.hidden) return
  const draftAnswer = panel.querySelector('#poem-brainstorm-answer')?.value
  const { field, direction, basicMode } = state.poemBrainstorm
  const messages = state.messages.filter(message => message.stage === 'notebook' && message.kind === 'chat')
  const question = poemNotebookFields.find(([id]) => id === field)
  const history = messages.map(message => poemHelperMessage(message)).join('')
  const composer = question && !state.busy ? `
    <label for="poem-brainstorm-answer" class="poem-brainstorm-label">${question[1]}에 답하기</label>
    <form id="poem-brainstorm-form" class="chat-composer">
      <textarea id="poem-brainstorm-answer" name="answer" rows="2" maxlength="400" placeholder="한두 낱말로 답해도 좋아요." required></textarea>
      <button class="button button-primary" type="submit">답변 보내기</button>
    </form>` : ''
  const questionAction = question
    ? '<button class="tool-button" type="button" data-action="poem-brainstorm-skip">이 질문 건너뛰기</button>'
    : nextPoemQuestion() ? `<button class="button button-secondary" type="button" data-action="poem-brainstorm-start">${messages.length ? '질문 이어가기' : '대화 시작하기'}</button>` : ''
  panel.innerHTML = `
    <div class="poem-brainstorm-heading">
      ${poemHelperAvatar('heading')}
      <div>
        <h2 id="poem-brainstorm-heading">${poemHelperName}와 시상 모으기</h2>
        <p class="poem-work-intro">질문에 답하면 시 수첩에 적혀요. 이름, 학교, 연락처는 적지 않아요.</p>
      </div>
    </div>
    ${history ? `<div class="chat-stream" role="log" aria-label="시상 대화">${history}</div>` : ''}
    ${state.busy ? `<p class="poem-brainstorm-status" role="status">${poemHelperName}가 생각을 모으고 있어요…</p>` : composer}
    ${state.busy ? '' : `<div class="poem-brainstorm-actions">
      ${questionAction}
      <button class="tool-button" type="button" data-action="poem-brainstorm-direction" ${hasPoemNotes() && !direction ? '' : 'disabled'}>시 쓰기 방향 정리하기</button>
    </div>`}
    ${basicMode ? `<p class="poem-brainstorm-status">${poemHelperName}의 기본 안내로 진행 중이에요.</p>` : ''}
    ${direction ? `<div class="poem-draft-summary poem-brainstorm-direction" tabindex="-1">
      <h3>시 쓰기 방향</h3><p>${safe(direction)}</p>
      <p>다음 화면의 시 수첩 메모에서 보면서 쓸 수 있어요.</p>
    </div>` : ''}`
  const stream = panel.querySelector('.chat-stream')
  if (stream) stream.scrollTop = stream.scrollHeight
  const answer = panel.querySelector('#poem-brainstorm-answer')
  if (draftAnswer && answer) answer.value = draftAnswer
  if (focus) panel.querySelector('#poem-brainstorm-answer, .poem-brainstorm-direction')?.focus({ preventScroll: true })
}

function cancelPoemBrainstorm() {
  if (!poemBrainstormRequest) return
  poemBrainstormRequest.abort()
  poemBrainstormRequest = null
  state.busy = false
}

async function requestPoemBrainstorm(target, context, answered, controller) {
  const timeout = setTimeout(() => controller.abort(), 13_000)
  try {
    const token = await state.user.getIdToken()
    if (controller.signal.aborted) return ''
    const response = await fetch('/.netlify/functions/poem-brainstorm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ target, context, answered }),
      signal: controller.signal,
    })
    if (!response.ok) return ''
    const result = await response.json()
    return typeof result.text === 'string' ? result.text.trim() : ''
  } catch {
    return ''
  } finally {
    clearTimeout(timeout)
  }
}

async function advancePoemBrainstorm({ summarize = false, answered } = {}) {
  if (!classFeatures?.enablePoemHelper || poemBrainstormRequest) return
  rememberPoemNotebook()
  const chat = state.poemBrainstorm
  const next = summarize ? undefined : nextPoemQuestion()
  chat.field = null
  if (!next && !hasPoemNotes()) { renderPoemBrainstorm(); return }

  const session = state.session
  const context = poemBrainstormContext()
  const controller = new AbortController()
  poemBrainstormRequest = controller
  state.busy = true
  renderPoemBrainstorm()
  const text = await requestPoemBrainstorm(next?.[0] || 'direction', context, answered, controller)
  if (session !== state.session || poemBrainstormRequest !== controller) return

  poemBrainstormRequest = null
  state.busy = false
  chat.basicMode = !text
  if (next) {
    chat.field = next[0]
    const { question } = poemQuestionGuide(next[0], context)
    recordPoemNotebookMessage('assistant', text || (answered ? `수첩에 답을 담았어요. ${question}` : question))
  } else {
    const current = poemBrainstormContext()
    const direction = JSON.stringify(current) === JSON.stringify(context) ? text : ''
    chat.basicMode = !direction
    chat.direction = direction || basicPoemDirection(current)
    if (chat.direction) recordPoemNotebookMessage('assistant', chat.direction, 'direction')
  }
  renderPoemBrainstorm(true)
}

function renderPoemNotebook() {
  ensurePoemStudio()
  const seeds = poemCardContext()
  const summary = Object.entries(poemCardLabels)
    .filter(([key]) => seeds[key])
    .map(([key, label]) => `${label} · ${seeds[key]}`).join(' / ')
  const fields = poemNotebookFields.map(([id, label, placeholder]) => `<label class="poem-note-field ${id === 'mood' ? 'full' : ''}">${label}<textarea name="${id}" placeholder="${placeholder}">${safe(state.poemNotebook[id] || '')}</textarea></label>`).join('')
  poemFrame('poem-notebook', `<header class="poem-stage-heading"><p class="eyebrow">02 · SENSE NOTEBOOK</p><h1>시 수첩에 감각을 모아요</h1><p>한두 낱말만 적어도 괜찮아요. 빈칸은 건너뛰어도 돼요.</p></header>
    <section class="poem-work-card">
      <div class="poem-draft-summary">
        <h3>${seeds.hasSelection ? '내가 고른 시상' : '지금 펼쳐진 시상'}</h3>
        <p>${safe(summary)}</p>
        ${seeds.free ? `<p>나만의 시상 · ${safe(seeds.free)}</p>` : ''}
      </div>
      <form id="poem-notebook-form" class="poem-notebook-grid">${fields}</form>
      <section id="poem-brainstorm" class="poem-brainstorm" aria-labelledby="poem-brainstorm-heading"></section>
      <div class="poem-stage-actions">
        <button class="button button-secondary" type="button" data-action="poem-cards-back">시상 카드로</button>
        <button class="button button-primary" type="button" data-action="poem-write">시 쓰기 →</button>
      </div>
    </section>`)
  renderPoemBrainstorm()
}

function renderPoemScrap() {
  state.poemMode = 'scrap'
  const draft = state.scrapDraft
  const body = draft.body || ''
  const lines = body ? body.split('\n').length : 0
  const stanzas = body.trim() ? body.trim().split(/\n\s*\n/).length : 0
  const characters = Array.from(body).length
  const noSpaces = Array.from(body.replace(/\s/g, '')).length
  poemFrame('', `<header class="poem-stage-heading"><p class="eyebrow">POEM SCRAPBOOK</p><h1>마음에 남은 시를 담아요</h1><p>시를 지은 사람과 출처를 적고, 줄과 연을 살려 옮겨 적어 보세요.</p></header><section class="poem-work-card"><label class="editor-field poem-write-field activity-date-field"><span>&#54876;&#46041; &#45216;&#51676;</span><input id="activity-date" type="date" value="${safe(state.activityDate)}" required></label><div class="poem-scrap-meta"><label class="editor-field poem-write-field"><span>시 제목</span><input id="poem-title" maxlength="120" value="${safe(draft.title)}" placeholder="시 제목"></label><label class="editor-field poem-write-field"><span>시인 (지은이)</span><input id="poem-author" maxlength="100" value="${safe(draft.author)}" placeholder="시를 지은 사람"></label><label class="editor-field poem-write-field"><span>시집 / 책 제목 (선택)</span><input id="poem-source-title" maxlength="160" value="${safe(draft.sourceTitle)}" placeholder="책이나 시집 이름"></label><label class="editor-field poem-write-field"><span>쪽수 (선택)</span><input id="poem-source-page" maxlength="40" value="${safe(draft.sourcePage)}" placeholder="예: 24쪽"></label></div><label class="editor-field poem-write-field"><span>시 본문</span><textarea id="poem-body" placeholder="줄을 바꿔 행을 나누고, 빈 줄로 연을 나누어 적어 보세요.">${safe(body)}</textarea></label><div class="poem-counts" id="poem-counts"><span>${stanzas}연</span><span>${lines}행</span><span>${characters}자 · 공백 제외 ${noSpaces}자</span></div><div class="poem-preview" id="poem-preview">${highlightPoem(body) || '<span class="small-note">옮겨 적은 시가 여기에 보여요.</span>'}</div><div class="poem-notebook-grid poem-scrap-notes"><label class="poem-note-field">마음에 남은 구절<textarea id="poem-favorite-quote" placeholder="다시 읽고 싶은 한 구절을 적어요.">${safe(draft.favoriteQuote)}</textarea></label><label class="poem-note-field">이 시를 고른 이유와 나의 생각<textarea id="poem-reflection" placeholder="왜 이 시를 골랐나요? 어떤 마음이 들었나요?">${safe(draft.reflection)}</textarea></label></div><p id="poem-scrap-error" class="poem-error" role="status"></p><div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-choice">시 고르기로</button><button class="button button-primary" type="button" data-action="poem-scrap-art">시화 그리기 →</button></div></section>`)
}

function repeatedPoemWords(text) {
  const words = text.match(/[가-힣]{2,}/g) || []
  const counts = new Map()
  words.forEach(word => counts.set(word, (counts.get(word) || 0) + 1))
  return new Set([...counts].filter(([, count]) => count > 1).map(([word]) => word))
}

function highlightPoem(text) {
  const repeated = repeatedPoemWords(text)
  const tokens = text.match(/[가-힣]{2,}|[^가-힣]+/g) || []
  return tokens.map(token => {
    const className = /처럼|같이|같다|듯이|듯/.test(token) ? 'poem-metaphor' : repeated.has(token) ? 'poem-repeat' : ''
    return className ? `<mark class="${className}">${safe(token)}</mark>` : safe(token)
  }).join('')
}

function poemContextFields() {
  const { scene, mood, object, free } = poemCardContext()
  return {
    scene, moodSeed: mood, object, freePrompt: free,
    senseVisible: state.poemNotebook.visible || '', senseSounds: state.poemNotebook.sounds || '',
    senseSmellTaste: state.poemNotebook.smellTaste || '', senseTouch: state.poemNotebook.touch || '',
    metaphor: state.poemNotebook.metaphor || '', refrain: state.poemNotebook.repeat || '', heartMemo: state.poemNotebook.mood || '',
  }
}

function poemWritingMessages() {
  return state.messages.filter(message => message.stage !== 'notebook' && !message.failed)
}

function poemHelperMarkup() {
  const messages = state.key ? poemWritingMessages().map(message => poemHelperMessage(message)).join('') : ''
  const typing = state.key && state.busy ? poemHelperMessage({ role: 'assistant', text: '생각을 모으고 있어요…' }, true) : ''
  const chat = state.key ? `<div class="chat-stream" id="poem-helper-stream" aria-live="polite">${messages}${typing}</div><form id="poem-helper-form" class="chat-composer"><textarea name="message" rows="2" placeholder="떠오른 시상이나 표현을 함께 살펴봐요." ${state.busy ? 'disabled' : ''}>${safe(state.poemMetaphorPending)}</textarea><button class="button button-secondary" type="submit" ${state.busy ? 'disabled' : ''}>보내기</button></form>`
    : `<label class="poem-metaphor-pending">책책이에게 보낼 질문 초안<textarea id="poem-metaphor-pending" rows="2" placeholder="시어를 고르면 질문 초안이 여기에 와요.">${safe(state.poemMetaphorPending)}</textarea></label><div class="poem-ai-key"><input id="poem-api-key" type="password" autocomplete="off" placeholder="선택 사항 · OpenAI API 키" value="${safe(state.poemApiKeyDraft)}"><button class="button button-secondary" type="button" data-action="poem-ai-connect" ${state.busy ? 'disabled' : ''}>${poemHelperName} 연결</button></div><p class="small-note">초안은 이 화면에서 다듬을 수 있어요. 도우미 연결은 선택 사항이며, 키는 저장하지 않습니다.</p>`
  return `<details class="poem-ai-helper" ${state.poemHelperOpen ? 'open' : ''}><summary><span class="poem-helper-summary">${poemHelperAvatar('guide')}<span>${poemHelperName}에게 시 표현을 물어보기 · 선택 도우미</span></span></summary><div class="poem-ai-content"><p class="poem-metaphor-notice" role="status">${safe(state.poemMetaphorNotice)}</p>${chat}<p class="poem-error" role="status">${safe(state.poemHelperError)}</p></div></details>`
}

function clearPoemArtwork() {
  artworkRevision += 1
  if (state.poemArtwork) URL.revokeObjectURL(state.poemArtwork.url)
  state.poemArtwork = null
  state.poemArtworkLoading = false
  state.poemArtworkError = ''
}

function updatePoemArtwork() {
  const panel = app.querySelector('.poem-artwork-upload')
  if (!panel) return
  const image = panel.querySelector('img')
  const url = state.poemArtwork?.url || activityDrawingUrl(state.editingPoem?.drawing)
  image.hidden = !url
  if (url) image.src = url
  else image.removeAttribute('src')
  panel.querySelector('[data-action="poem-artwork-remove"]').hidden = !state.poemArtwork
  showSaveStatus('poem-artwork-status', state.poemArtworkError || (state.poemArtworkLoading ? '그림을 준비하고 있어요…'
    : state.poemArtwork ? '시를 저장하면 이 그림을 함께 저장해요.' : url ? '지금 저장된 시화예요.' : ''), Boolean(state.poemArtworkError))
}

function poemArtworkMarkup() {
  return `<fieldset class="poem-artwork-upload"><legend>시화 그림 파일</legend>
    <p id="poem-artwork-hint">PNG, JPG, WEBP · 최대 8MB</p>
    <div class="poem-artwork-actions">
      <label class="button button-secondary poem-artwork-file">그림 파일 선택
        <input id="poem-artwork-file" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" aria-describedby="poem-artwork-hint">
      </label>
      <button type="button" class="tool-button" data-action="poem-artwork-remove" hidden>첨부 취소</button>
    </div>
    <img alt="시화 미리보기" hidden>
    <p id="poem-artwork-status" class="save-status" role="status"></p>
  </fieldset>`
}

async function selectPoemArtwork(input) {
  const file = input.files?.[0]
  if (!file || state.saving) return
  input.value = ''
  const revision = ++artworkRevision
  state.poemArtworkLoading = true
  state.poemArtworkError = ''
  updatePoemArtwork()
  try {
    const drawing = await preparePoemArtwork(file)
    if (revision !== artworkRevision) return
    if (state.poemArtwork) URL.revokeObjectURL(state.poemArtwork.url)
    state.poemArtwork = { drawing, url: URL.createObjectURL(drawing.blob) }
  } catch (error) {
    if (revision === artworkRevision) state.poemArtworkError = error.code === 'poem/artwork'
      ? error.message : '그림을 읽지 못했어요. 다른 그림을 골라 주세요.'
  } finally {
    if (revision === artworkRevision) {
      state.poemArtworkLoading = false
      updatePoemArtwork()
    }
  }
}

function startPoemEdit(id) {
  const record = state.poemRecords.find(item => item.id === id && item.uid === state.user.uid)
  if (!isOriginalPoem(record)) return
  clearPoemArtwork()
  state.poemCards = null
  ensurePoemStudio()
  state.editingPoem = record
  state.category = 'poem'
  state.poemMode = 'creation'
  state.activityDraft = null
  state.activityId = record.id
  state.activityCreatedAt = record.clientCreatedAt || new Date().toISOString()
  state.activityDate = record.activityDate || todayInKorea()
  state.poemDraft = { title: record.fields?.title || record.title || '', body: record.fields?.body || '' }
  state.view = 'poem-write'
  renderPoemWrite()
}

function renderPoemWrite() {
  ensurePoemStudio()
  const editing = Boolean(state.editingPoem)
  const body = state.poemDraft.body || ''
  const lines = body ? body.split('\n').length : 0
  const stanzas = body.trim() ? body.trim().split(/\n\s*\n/).length : 0
  const characters = Array.from(body).length
  const noSpaces = Array.from(body.replace(/\s/g, '')).length
  const fields = editing ? (state.editingPoem.fields || {}) : poemContextFields()
  const notes = [fields.senseVisible, fields.senseSounds, fields.senseSmellTaste, fields.senseTouch, fields.metaphor, fields.refrain, fields.heartMemo].filter(Boolean).join(' · ')
  const direction = state.poemBrainstorm.direction
  poemFrame('poem-write', `<header class="poem-stage-heading"><p class="eyebrow">03 · WRITE YOUR POEM</p><h1>${editing ? '시와 시화를 수정해요' : '연과 행으로 시를 써요'}</h1><p>한 행씩 적고, 빈 줄로 연을 나눠 보세요. 시의 모양은 내가 정해요.</p></header>
    ${state.poemSceneBadgeToast ? `<div class="poem-scene-badge-toast" role="status" aria-live="polite">${renderBadge('seedling-poet', { compact: true })}<span>한 줄을 남겼어요! 새싹 시인 뱃지와 함께 이 장면을 시로 키워 봐요.</span></div>` : ''}
    <div class="poem-write-layout">
      <form id="entry-form" class="poem-work-card">
        <label class="editor-field poem-write-field activity-date-field"><span>&#54876;&#46041; &#45216;&#51676;</span><input id="activity-date" name="activityDate" type="date" value="${safe(state.activityDate)}" required></label>
        <label class="editor-field poem-write-field"><span>시 제목</span><input id="poem-title" name="title" maxlength="80" value="${safe(state.poemDraft.title)}" placeholder="시의 제목을 지어 봐요"></label>
        <label class="editor-field poem-write-field"><span>시 본문</span><textarea id="poem-body" name="body" placeholder="한 행씩 적고, 빈 줄로 연을 나누어 보세요.">\n${safe(body)}</textarea></label>
        <div class="poem-counts" id="poem-counts"><span>${stanzas}연</span><span>${lines}행</span><span>${characters}자 · 공백 제외 ${noSpaces}자</span></div>
        <p class="small-note">비유 표현은 살구색, 반복되는 낱말은 세이지색으로 표시해요.</p>
        ${poemArtworkMarkup()}
        <p id="entry-status" class="save-status" role="status"></p>
        <div class="poem-stage-actions">
          <button class="button button-primary" type="submit">${editing ? '수정 저장' : '시 저장하기'}</button>
          ${editing ? '' : '<button class="button button-secondary" type="button" data-action="poem-art">시화 그리기 →</button>'}
        </div>
      </form>
      <aside>
        <h2 class="poem-preview-title" id="poem-preview-title">${safe(state.poemDraft.title || '나의 시')}</h2>
        <div class="poem-preview" id="poem-preview">${highlightPoem(body) || '<span class="small-note">여기에 시가 미리 보여요.</span>'}</div>
        <div class="poem-draft-summary">
          <h3>시 수첩 메모</h3>
          ${notes ? `<p>${safe(notes)}</p>` : ''}
          ${fields.freePrompt ? `<p>나만의 시상 · ${safe(fields.freePrompt)}</p>` : ''}
          ${!notes && !fields.freePrompt ? '<p>아직 적은 메모가 없어요.</p>' : ''}
          ${direction ? `<div class="poem-writing-direction"><h4>시 쓰기 방향</h4><p>${safe(direction)}</p></div>` : ''}
        </div>
      </aside>
    </div>
    ${editing ? '' : poemHelperMarkup()}
    <div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="${editing ? 'cancel-poem-edit' : 'poem-notebook-back'}">${editing ? '시 목록으로' : '시 수첩으로'}</button></div>`)
  updatePoemArtwork()
  app.querySelector('#poem-api-key')?.addEventListener('input', event => { state.poemApiKeyDraft = event.target.value })
}

function renderPoemArt() {
  const isScrap = state.poemMode === 'scrap'
  poemFrame('poem-art', `<header class="poem-stage-heading"><p class="eyebrow">04 · DRAW YOUR POEM</p><h1>시화로 마음을 더해요</h1><p>그림은 선택이에요. 시만 저장해도 괜찮아요.</p></header>
    <section class="poem-work-card"><h2 class="poem-preview-title">${safe(state.poemDraft.title || '나의 시')}</h2><div class="poem-preview">${highlightPoem(state.poemDraft.body)}</div></section>
    <form id="entry-form" class="poem-art-layout">
      <input type="hidden" name="title" value="${safe(state.poemDraft.title)}">
      <input type="hidden" name="body" value="${safe(state.poemDraft.body)}">
      <input type="hidden" name="activityDate" value="${safe(state.activityDate)}">
      <section class="drawing-card">
        <div class="drawing-heading"><div><p class="eyebrow">DRAW YOUR POEM</p><h2>나의 시화</h2></div><span class="drawing-badge">그림은 선택이에요</span></div>
        <div class="canvas-tools">
          <label class="tool-control">색상 <input id="draw-color" type="color" value="#526b4d" aria-label="펜 색상"></label>
          <label class="tool-control range-control">명도 <input id="draw-brightness" type="range" min="30" max="150" value="100"><output id="brightness-value">100%</output></label>
          <label class="tool-control range-control">불투명도 <input id="draw-opacity" type="range" min="10" max="100" value="100"><output id="opacity-value">100%</output></label>
          <label class="tool-control range-control">붓 크기 <input id="draw-size" type="range" min="1" max="40" value="6"><output id="size-value">6</output></label>
        </div>
        <div class="canvas-actions">
          <button type="button" class="tool-button" data-draw="pen" aria-pressed="true">펜</button>
          <button type="button" class="tool-button" data-draw="eraser" aria-pressed="false">지우개</button>
          <span class="tool-spacer"></span>
          <button type="button" class="tool-button" data-draw="undo">실행 취소</button>
          <button type="button" class="tool-button" data-draw="redo">다시 실행</button>
          <button type="button" class="tool-button clear-tool" data-draw="clear">모두 지우기</button>
        </div>
        <div class="canvas-wrap"><canvas id="drawing-canvas" aria-label="시화를 그리는 캔버스"></canvas></div>
        <p class="canvas-tip">손가락이나 마우스로 그려 보세요.</p>
        ${isScrap ? '' : poemArtworkMarkup()}
        <div class="poem-stage-actions">
          <button class="button button-primary" type="submit">시와 시화 저장하기</button>
          <button class="button button-secondary" type="submit" data-save-text-only>시만 저장하기</button>
        </div>
        <p id="entry-status" class="save-status" role="status" aria-live="polite"></p>
      </section>
    </form>
    <div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-write-back">시 쓰기로 돌아가기</button></div>`)
  if (isScrap) {
    app.querySelector('.poem-stage-heading h1').textContent = '스크랩한 시의 장면을 그려요'
    app.querySelector('.poem-stage-heading p:last-child').textContent = '시에서 떠오른 장면을 그림으로 남겨요.'
    app.querySelector('[type="submit"]').textContent = '스크랩과 시화 저장하기'
    app.querySelector('[data-save-text-only]').textContent = '스크랩만 저장하기'
    app.querySelector('[data-action="poem-write-back"]').dataset.action = 'poem-scrap-back'
    app.querySelector('[data-action="poem-scrap-back"]').textContent = '스크랩 수정하기'
    for (const name of ['author', 'sourceTitle', 'sourcePage', 'favoriteQuote', 'reflection']) {
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = name
      input.value = state.scrapDraft[name] || ''
      app.querySelector('#entry-form').append(input)
    }
  }
  canvasController = setupDrawingCanvas(app, state.activityDraft?.drawing)
  updatePoemArtwork()
}

function renderKeySetup(error = '') {
  const item = categories[state.category]
  shell(`<div class="progress-label"><span>선택한 활동</span><strong>${item.icon} ${item.label}</strong><button class="link-button" data-action="choose">활동 바꾸기</button></div>
    <section class="key-card"><div class="key-icon" aria-hidden="true">✳</div><p class="eyebrow">CHATBOT SETUP</p><h1>오늘의 이야기를<br><span>함께 나눠볼까요?</span></h1><p class="key-copy">대화를 시작하려면 OpenAI API 키가 필요해요. 키를 한 번 확인한 뒤 대화가 시작됩니다.</p>
      <label class="field-label" for="api-key">OpenAI API Key</label><div class="key-input-row"><input id="api-key" type="password" autocomplete="off" placeholder="sk-…" aria-describedby="key-notice key-error"><button class="button button-primary" data-action="verify-key" type="button" ${state.busy ? 'disabled' : ''}>${state.busy ? '확인 중…' : '키 확인하고 시작'}</button></div>
      <p id="key-error" class="error-message" role="alert">${safe(error)}</p>
      <p id="key-notice" class="small-note">키는 이 브라우저 탭 안에서만 사용하고 저장하지 않아요. 공개된 화면에서 키를 입력하면 노출될 수 있으니 개인 테스트용 키만 사용하고, 사용 후에는 키를 폐기하거나 교체해 주세요. 대화 내용은 OpenAI API로 전송됩니다.</p>
      <button class="link-button" data-action="choose">← 카테고리 다시 고르기</button></section>`)
}

function renderChat(error = '') {
  const item = categories[state.category]
  const canEnd = state.exchanges >= 3 || state.exchanges >= 7
  shell(`<div class="progress-label"><span>오늘의 활동 · ${item.label}</span><span class="turn-count">대화 ${state.exchanges} / 7</span></div>
    <section class="chat-panel"><div class="chat-heading"><div><p class="eyebrow">우리의 대화</p><h1>오늘 하루는 어땠나요?</h1></div><span class="bot-avatar" aria-hidden="true">보</span></div>
      <div class="chat-stream" id="chat-stream" aria-live="polite">${state.messages.map(m => `<div class="message ${m.role === 'assistant' ? 'bot-message' : 'user-message'}"><span class="message-name">${m.role === 'assistant' ? '다정한 보감이' : '나'}</span><p>${safe(m.text)}</p></div>`).join('')}${state.busy ? '<div class="message bot-message"><span class="message-name">다정한 보감이</span><p class="typing">생각을 정리하고 있어요…</p></div>' : ''}</div>
      <p class="error-message chat-error" role="alert">${safe(error)}</p><form id="chat-form" class="chat-composer"><label class="sr-only" for="chat-input">대화 입력</label><textarea id="chat-input" rows="2" placeholder="편하게 이야기해 주세요" ${state.busy || state.exchanges >= 7 ? 'disabled' : ''}></textarea><button class="button button-primary" type="submit" ${state.busy || state.exchanges >= 7 ? 'disabled' : ''}>보내기 <span aria-hidden="true">↑</span></button></form>
      <div class="chat-actions"><p>${state.exchanges < 3 ? `글쓰기와 그림으로 넘어가려면 ${3 - state.exchanges}번 더 이야기해요.` : state.exchanges >= 7 ? '대화가 충분히 쌓였어요. 기록을 마무리해 볼까요?' : '이야기를 더 이어가거나 기록을 마무리할 수 있어요.'}</p><button class="button button-secondary" data-action="finish-chat" ${!canEnd || state.busy ? 'disabled' : ''} type="button">Chatbot과의 대화 끝내기 <span aria-hidden="true">→</span></button></div>
      <p class="small-note safety-note">대화에는 이름, 학교, 연락처 같은 개인정보를 적지 않아요. 마음이 많이 힘들거나 위험하다고 느껴지면 믿을 수 있는 어른에게 바로 알려주세요.</p></section>`)
  const stream = document.querySelector('#chat-stream')
  stream.scrollTop = stream.scrollHeight
  document.querySelector('#chat-input')?.focus()
}

function editorFields(item) {
  return item.fields.map(([id, label, placeholder, type]) => {
    const poemBody = state.category === 'poem' && id === 'body'
    return `<label class="editor-field"><span>${poemBody ? '시 본문 · 연과 행을 나누어 써요' : label}</span>${type === 'textarea' ? `<textarea name="${id}" rows="${poemBody ? 10 : id === 'body' || id === 'learning' ? 5 : 3}" placeholder="${poemBody ? '한 행씩 적고, 빈 줄로 연을 나누어 보세요.' : placeholder}" required></textarea>` : `<input name="${id}" type="text" placeholder="${placeholder}" required>`}</label>`
  }).join('')
}

function renderEditor() {
  const item = categories[state.category]
  shell(`<div class="progress-label"><span>${item.icon} ${item.label}</span><span>대화 ${state.exchanges}번을 마쳤어요</span></div><form id="entry-form" class="editor-layout"><section class="writing-card"><p class="eyebrow">MY JOURNAL</p><h1>${item.title}</h1><p class="editor-hint">${item.hint}</p>${editorFields(item)}<button class="button button-primary submit-button" type="submit">오늘 기록 제출하기 <span aria-hidden="true">→</span></button><p id="entry-status" class="save-status" role="status" aria-live="polite"></p></section>
    <section class="drawing-card"><div class="drawing-heading"><div><p class="eyebrow">DRAW YOUR DAY</p><h2>${item.art}</h2></div><span class="drawing-badge">그림은 필수가 아니에요</span></div><div class="canvas-tools"><label class="tool-control">색상 <input id="draw-color" type="color" value="#526b4d" aria-label="펜 색상"></label><label class="tool-control range-control">명도 <input id="draw-brightness" type="range" min="30" max="150" value="100"><output id="brightness-value">100%</output></label><label class="tool-control range-control">불투명도 <input id="draw-opacity" type="range" min="10" max="100" value="100"><output id="opacity-value">100%</output></label><label class="tool-control range-control">붓 크기 <input id="draw-size" type="range" min="1" max="40" value="6"><output id="size-value">6</output></label></div>
      <div class="canvas-actions"><button type="button" class="tool-button" data-draw="pen" aria-pressed="true">✎ 펜</button><button type="button" class="tool-button" data-draw="eraser" aria-pressed="false">⌫ 지우개</button><span class="tool-spacer"></span><button type="button" class="tool-button" data-draw="undo">↶ 실행 취소</button><button type="button" class="tool-button" data-draw="redo">↷ 다시 실행</button><button type="button" class="tool-button clear-tool" data-draw="clear">전체 지우기</button></div>
      <div class="canvas-wrap"><canvas id="drawing-canvas" aria-label="오늘의 그림을 그리는 캔버스"></canvas></div><p class="canvas-tip">마우스나 손가락으로 그려보세요. 흰 종이 위에 자유롭게 표현해요.</p></section></form>`)
  if (state.activityDraft) fillForm(document.querySelector('#entry-form'), state.activityDraft.fields)
  state.activityId ||= crypto.randomUUID()
  state.activityCreatedAt ||= new Date().toISOString()
  canvasController = setupDrawingCanvas(app, state.activityDraft?.drawing)
}

function renderWage() {
  shell(`<div class="progress-label wage-navigation"><span>MY WEEKLY RECORD</span><span>나의 활동 기록</span>${isDemoUser(state.user) ? '' : '<a class="link-button" href="/roles.html">우리 반 1인 1역</a>'}<button type="button" class="link-button" data-action="return-activity">← 활동으로 돌아가기</button></div>
    <section class="wage-layout"><div class="wage-form-card"><p class="eyebrow">WEEKLY ACTIVITY</p><h1>주급기입장</h1><p class="editor-hint">한 주 동안 맡은 역할과 활동을 기록해요.</p>
    <form id="wage-form" class="wage-form">
      <label class="editor-field"><span>주차</span><input name="week" type="number" min="1" max="52" placeholder="예: 3" required></label>
      <label class="editor-field"><span>날짜</span><input name="date" type="date" value="${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())}" required></label>
      <label class="editor-field"><span>활동 / 역할 내용</span><textarea name="activity" rows="3" placeholder="예: 교실 화분에 물 주기" required></textarea></label>
      <div class="wage-input-pair"><label class="editor-field"><span>주급 금액 또는 포인트</span><input name="amount" type="number" min="0" placeholder="예: 500" required></label><label class="editor-field"><span>단위</span><select name="unit"><option value="won">원</option><option value="points">포인트</option></select></label></div>
      <label class="editor-field"><span>한 줄 소감</span><textarea name="reflection" rows="2" placeholder="해보니 어떤 마음이 들었나요?"></textarea></label>
      <button class="button button-primary" type="submit">주급 기록 추가하기 <span aria-hidden="true">＋</span></button>
      <p id="wage-status" class="save-status" role="status" aria-live="polite">${safe(state.wageMessage)}</p>
    </form></div><div class="wage-list-card"><div class="list-heading"><div><p class="eyebrow">MY RECORDS</p><h2>이번 주급 내역</h2></div><span id="wage-count" class="record-count">${state.wages.length}건</span></div>
      <div id="wage-list" class="wage-list" aria-live="polite"></div>
      <p id="wage-list-status" class="small-note" role="status"></p><button type="button" class="link-button" data-action="retry-wages" hidden>내역 다시 불러오기</button>
    </div></section>`)
  if (state.wageDraft) fillForm(document.querySelector('#wage-form'), state.wageDraft)
  updateWageList()
}

function updateWageList() {
  const list = document.querySelector('#wage-list')
  if (!list) return
  list.innerHTML = state.wages.length ? state.wages.map(row => `<article class="wage-row"><div class="wage-row-top"><strong>${safe(row.activity)}</strong><span>${safe(row.week)}주차 · ${safe(row.date)}</span></div><p>${safe(row.reflection || '한 줄 소감이 없어요.')}</p><span class="wage-amount">${safe(row.amount)} ${row.unit === 'points' ? '포인트' : '원'}</span></article>`).join('')
    : `<div class="empty-state"><span>✿</span><p>${state.wagesLoading ? '나의 주급 내역을 불러오고 있어요…' : state.wagesError ? '주급 내역을 불러오지 못했어요.' : state.wagesFromCache ? '연결되면 저장된 내역을 확인할 수 있어요.' : '아직 적은 주급 기록이 없어요.<br>이번 주 활동을 첫 기록으로 남겨볼까요?'}</p></div>`
  document.querySelector('#wage-count').textContent = `${state.wages.length}건`
  const status = document.querySelector('#wage-list-status')
  status.textContent = state.wagesError || (state.wagesFromCache ? '서버에 연결 중이에요. 마지막으로 확인한 내역을 보여드려요.' : '내 계정에 저장된 주급 기록이에요.')
  status.classList.toggle('is-error', Boolean(state.wagesError))
  document.querySelector('[data-action="retry-wages"]').hidden = !state.wagesError
}

function renderSubmitted(record) {
  const isScrap = record.mode === 'scrap' || record.type === 'existing'
  const label = isScrap ? '기존 시 스크랩' : categories[record.category].label
  const title = isScrap ? '기존 시 스크랩 기록이 저장되었어요.' : '시 기록이 저장되었어요.'
  shell(`<section class="success-card"><span class="success-mark" aria-hidden="true">&#10047;</span><p class="eyebrow">TODAY'S RECORD</p><h1>${safe(title)}</h1><p class="intro" role="status">${safe(label)} 기록이 저장되었어요.</p><div class="submitted-preview"><strong>${safe(record.title || categories[record.category].title)}</strong><p>${safe(Object.values(record.fields).filter(Boolean).join(' &#183; ') || '저장한 기록')}</p>${record.drawing ? `<img class="submitted-drawing" src="${safe(record.drawing.downloadURL)}" alt="${safe(label)} 시화"><span class="drawing-saved">시화도 함께 저장했어요.</span>` : ''}</div><div class="actions"><a class="button button-primary" href="/mypage.html">마이페이지에서 보기</a><button class="button button-secondary" data-action="choose">다른 기록 작성하기</button></div><p class="small-note">마이페이지에서 언제든 다시 읽어봐요.</p></section>`)
}
function render(error = '') {
  if (!state.authReady) return renderAuthNotice('로그인 상태를 확인하고 있어요…')
  if (!state.user) return renderAuthNotice('처음 화면에서 Google 계정으로 로그인한 뒤 활동을 시작해 주세요.')
  if (state.view === 'choose') return renderChoose()
  if (state.view === 'poem-choice') return renderPoemChoice()
  if (state.view === 'poem-scrap') return renderPoemScrap()
  if (state.view === 'poem-existing') return renderExistingPoems()
  if (state.view === 'poem-cards') return renderPoemCards()
  if (state.view === 'poem-notebook') return renderPoemNotebook()
  if (state.view === 'poem-write') return renderPoemWrite()
  if (state.view === 'poem-art') return renderPoemArt()
  if (state.view === 'setup') return renderKeySetup(error)
  if (state.view === 'chat') return renderChat(error)
  if (state.view === 'editor') return renderEditor()
  if (state.view === 'wage') return renderWage()
  if (state.view === 'submitted') return renderSubmitted(state.submittedRecord)
}

function promptForCategory() {
  const writingPoem = state.category === 'poem'
  const introduction = writingPoem
    ? `너는 초등학생이 자신의 시를 쓰도록 돕는 ${poemHelperName}야.`
    : `너는 초등학생의 통합 배움·성찰 기록장 '인성보감'에서 아이의 이야기를 듣는 다정하고 안전한 대화 친구야. 오늘 활동 카테고리는 '${categories[state.category].label}'이야.`
  const guidance = writingPoem
    ? '학생이 쓴 표현에서 눈에 띄는 점을 짧게 짚고, 스스로 다음 행을 떠올릴 수 있게 질문해. 시나 구절을 대신 쓰지 마.'
    : '카테고리 맥락에 맞는 오늘 하루 질문으로 시작해.'
  return `${introduction} 초등학생이 이해하기 쉬운 짧고 따뜻한 한국어로, 한 번에 질문 하나만 해. 답을 평가하거나 훈계하지 말고 아이의 마음을 인정해. 민감한 개인정보(이름, 학교, 주소, 연락처)를 묻지 마. 진단하거나 비밀을 약속하지 마. 아이가 위험하거나 자해 생각을 말하면 대화를 이어 캐묻지 말고 믿을 수 있는 어른에게 바로 알리도록 짧고 다정하게 말해. ${guidance}`
}

async function askOpenAI(key, messages) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: 'gpt-5-mini',
      instructions: promptForCategory(),
      input: messages.map(message => ({
        role: message.role === 'assistant' ? 'assistant' : 'user',
        content: message.text,
      })),
      // This budget includes reasoning as well as the visible answer.
      max_output_tokens: 2048,
      reasoning: { effort: 'minimal' },
      text: { verbosity: 'low' },
    }),
  })
  const data = await response.json().catch(() => null)
  const apiError = (message, code) => Object.assign(new Error(message), {
    code,
    status: response.status,
  })
  if (!response.ok) {
    const message = data?.error?.message || `요청을 처리하지 못했어요. (오류 ${response.status})`
    throw apiError(message, data?.error?.code)
  }
  if (!data || typeof data !== 'object') {
    throw apiError('API 응답을 읽지 못했어요. 잠시 후 다시 시도해 주세요.', 'invalid_response')
  }
  if (data.status === 'failed' || data.error) {
    throw apiError(data.error?.message || '답변 생성에 실패했어요. 다시 시도해 주세요.', data.error?.code)
  }
  if (data.status === 'incomplete') {
    const reason = data.incomplete_details?.reason
    // Log diagnostics only: never log the key or the student's conversation.
    console.warn('OpenAI 답변이 완성되지 않았습니다.', {
      status: data.status,
      reason,
      requestId: response.headers?.get('x-request-id'),
      outputTokens: data.usage?.output_tokens,
      reasoningTokens: data.usage?.output_tokens_details?.reasoning_tokens,
    })
    if (reason === 'max_output_tokens') {
      throw apiError('답변 생성 한도에 도달해 문장을 완성하지 못했어요. 다시 시도해 주세요.', reason)
    }
    if (reason === 'content_filter') {
      throw apiError('안전 기준에 따라 답변이 중단되었어요. 다른 말로 이야기해 주세요.', reason)
    }
    throw apiError('답변 생성이 중단되었어요. 잠시 후 다시 시도해 주세요.', 'incomplete_response')
  }
  const content = (data.output || []).flatMap(item => item.content || [])
  const answer = content
    .filter(part => part.type === 'output_text' && typeof part.text === 'string')
    .map(part => part.text)
    .join('\n')
    .trim()
  if (answer) return answer
  if (content.some(part => part.type === 'refusal')) {
    throw apiError('이 이야기에는 챗봇이 답하기 어려워요. 다른 주제로 이야기해 주세요.', 'refusal')
  }
  throw apiError('API가 답변 문장 없이 응답했어요. 잠시 후 다시 시도해 주세요.', 'empty_response')
}

function errorHint(error) {
  if (error instanceof TypeError) return 'API에 연결하지 못했어요. 네트워크를 확인해 주세요. 브라우저에서 직접 호출하는 방식이 차단될 수도 있어요.'
  if (error.status === 401 || error.code === 'invalid_api_key') return 'API 키를 확인할 수 없어요. 키가 정확하고 사용 가능한 상태인지 확인해 주세요.'
  if (/quota|billing/i.test(error.code || '')) return 'API 사용 한도 또는 결제 설정을 확인해 주세요.'
  if (error.status === 429) return '요청이 너무 많아요. 잠시 기다렸다가 다시 시도해 주세요.'
  if (error.status === 403) return '이 키에 모델 사용 권한이 없어요. OpenAI 프로젝트 권한을 확인해 주세요.'
  if (error.status === 404 || error.code === 'model_not_found') return '설정된 모델을 사용할 수 없어요. 모델 이름과 프로젝트의 접근 권한을 확인해 주세요.'
  return error.message
}

function fillForm(form, fields) {
  Object.entries(fields).forEach(([name, value]) => {
    const input = form.elements.namedItem(name)
    if (input) input.value = value
  })
}

function rememberDrafts() {
  if (state.view === 'poem-write') {
    state.poemDraft.title = document.querySelector('#poem-title')?.value ?? state.poemDraft.title
    state.poemDraft.body = document.querySelector('#poem-body')?.value ?? state.poemDraft.body
  }
  if (state.view === 'poem-scrap') {
    state.scrapDraft = {
      title: document.querySelector('#poem-title')?.value ?? state.scrapDraft.title,
      author: document.querySelector('#poem-author')?.value ?? state.scrapDraft.author,
      sourceTitle: document.querySelector('#poem-source-title')?.value ?? state.scrapDraft.sourceTitle,
      sourcePage: document.querySelector('#poem-source-page')?.value ?? state.scrapDraft.sourcePage,
      body: document.querySelector('#poem-body')?.value ?? state.scrapDraft.body,
      favoriteQuote: document.querySelector('#poem-favorite-quote')?.value ?? state.scrapDraft.favoriteQuote,
      reflection: document.querySelector('#poem-reflection')?.value ?? state.scrapDraft.reflection,
    }
    state.poemDraft = { title: state.scrapDraft.title, body: state.scrapDraft.body }
  }
  if (state.view === 'poem-notebook') rememberPoemNotebook()
  const entry = document.querySelector('#entry-form')
  if (entry && canvasController) {
    state.activityDraft = { fields: Object.fromEntries(new FormData(entry)), drawing: canvasController.capture() }
  }
  const wage = document.querySelector('#wage-form')
  if (wage) state.wageDraft = Object.fromEntries(new FormData(wage))
}

function resetActivity() {
  stopPoemListener()
  stopPoemRankListener()
  cancelPoemBrainstorm()
  clearPoemArtwork()
  state.key = ''
  state.messages = []
  state.exchanges = 0
  state.activityId = null
  state.activityCreatedAt = null
  state.activityDate = todayInKorea()
  state.activityDraft = null
  state.submittedRecord = null
  state.poemCards = null
  state.poemMetaphorItems = []
  state.poemMetaphorPending = ''
  state.poemMetaphorNotice = ''
  state.poemSceneBadgeToast = false
  state.poemNotebook = {}
  state.poemBrainstorm = null
  state.poemDraft = { title: '', body: '' }
  state.poemMode = 'creation'
  state.scrapDraft = { title: '', author: '', sourceTitle: '', sourcePage: '', body: '', favoriteQuote: '', reflection: '' }
  state.poemRecords = []
  state.poemRecordsLoading = false
  state.poemRecordsLoaded = false
  state.poemRecordsError = ''
  state.poemRanks = null
  state.poemRanksLoading = false
  state.poemRanksError = ''
  state.poemRankSaving = false
  state.poemArchiveMode = 'all'
  state.poemArchiveNotice = ''
  state.poemArchiveError = false
  state.editingPoem = null
  state.poemHelperError = ''
  state.poemApiKeyDraft = ''
  state.poemHelperOpen = false
}

function showSaveStatus(id, message, isError = false) {
  const status = document.querySelector(`#${id}`)
  if (!status) return
  status.textContent = message
  status.classList.toggle('is-error', isError)
}

function setFormSaving(form, saving, submitter) {
  form.setAttribute('aria-busy', String(saving))
  form.querySelectorAll('input,textarea,select,button').forEach(control => {
    if (saving) {
      control.dataset.previouslyDisabled = String(control.disabled)
      control.disabled = true
    } else {
      control.disabled = control.dataset.previouslyDisabled === 'true'
      delete control.dataset.previouslyDisabled
    }
  })
  const submit = submitter || form.querySelector('[type="submit"]')
  if (saving) {
    submit.dataset.originalLabel = submit.innerHTML
    submit.innerHTML = '<span class="saving-spinner" aria-hidden="true"></span> 저장하고 있어요…'
  } else {
    submit.innerHTML = submit.dataset.originalLabel
    delete submit.dataset.originalLabel
  }
  app.querySelectorAll('.topbar a, [data-action]').forEach(control => {
    if (saving) control.setAttribute('aria-disabled', 'true')
    else control.removeAttribute('aria-disabled')
  })
  canvasController?.setDisabled(saving)
}

function subscribeToWages() {
  stopWageListener()
  state.wagesLoading = true
  state.wagesError = ''
  updateWageList()
  const session = state.session
  try {
    stopWageListener = watchWageEntries(state.user, (records, fromCache) => {
      if (session !== state.session) return
      state.wages = records
      state.wagesLoading = false
      state.wagesFromCache = fromCache
      state.wagesError = ''
      updateWageList()
    }, error => {
      if (session !== state.session) return
      state.wagesLoading = false
      state.wagesError = firebaseErrorMessage(error)
      updateWageList()
    })
  } catch (error) {
    state.wagesLoading = false
    state.wagesError = firebaseErrorMessage(error)
    updateWageList()
  }
}

async function submitActivity(form, submitter) {
  const isPoem = state.category === 'poem'
  const isScrap = isPoem && state.poemMode === 'scrap'
  const editing = isPoem && Boolean(state.editingPoem)
  const textOnly = submitter?.hasAttribute('data-save-text-only')
  if (state.poemArtworkLoading && !textOnly) {
    showSaveStatus('entry-status', '그림이 준비되면 다시 저장해 주세요.', true)
    return
  }
  const fields = Object.fromEntries([...new FormData(form)].map(([name, value]) => [
    name, isPoem && name === 'body' ? value : value.trim(),
  ]))
  if (isPoem && !isScrap && !editing) Object.assign(fields, poemContextFields())
  const review = isPoem ? inspectPoemForReview(fields) : { needsReview: false, reviewReason: '' }
  const activityDate = fields.activityDate || state.activityDate
  delete fields.activityDate
  const requiredFields = isScrap ? [fields.title, fields.author, fields.body] : isPoem ? [fields.title, fields.body] : Object.values(fields)
  if (requiredFields.some(value => !value?.trim())) {
    showSaveStatus('entry-status', isPoem && !isScrap ? '시 제목과 본문을 먼저 적어 주세요.' : '빈칸에 오늘의 생각을 적어 주세요.', true)
    return
  }
  const session = state.session
  const user = state.user
  state.activityId ||= crypto.randomUUID()
  state.activityCreatedAt ||= new Date().toISOString()
  state.saving = true
  setFormSaving(form, true, submitter)
  showSaveStatus('entry-status', '오늘의 기록을 준비하고 있어요…')
  try {
    const drawing = textOnly ? null : state.poemArtwork?.drawing ?? await canvasController?.getPng()
    if (session !== state.session) return
    if (isScrap) fields.source = [fields.sourceTitle, fields.sourcePage].filter(Boolean).join(' · ')
    const record = await saveActivity({
      id: state.activityId, user, category: state.category, activityDate: isPoem ? activityDate : '', categoryLabel: isScrap ? '기존 시 스크랩' : categories[state.category].label,
      mode: isPoem ? (isScrap ? 'scrap' : 'creation') : '', type: isPoem ? (isScrap ? 'existing' : 'original') : '',
      ...review,
      fields, conversation: state.messages, turns: isPoem ? state.messages.filter(message => message.role === 'user').length : state.exchanges, drawing,
      clientCreatedAt: state.activityCreatedAt, editing,
      onProgress: message => { if (session === state.session) showSaveStatus('entry-status', message) },
    })
    if (session !== state.session) return
    state.activityDraft = null
    clearPoemArtwork()
    if (editing) {
      state.editingPoem = null
      state.poemRecords = state.poemRecords.map(item => item.id === record.id ? record : item)
      state.poemArchiveNotice = '시를 수정했어요.'
      state.poemArchiveError = false
      openPoemArchive()
      return
    }
    state.submittedRecord = record
    state.view = 'submitted'
    renderSubmitted(record)
  } catch (error) {
    if (session === state.session) {
      const retry = state.view === 'poem-art' && error?.code?.startsWith('storage/')
        ? ' 글을 먼저 남기려면 글만 저장하는 버튼을 눌러 주세요.'
        : ''
      showSaveStatus('entry-status', `${firebaseErrorMessage(error)} 작성한 내용은 이 화면에 남아 있어요.${retry}`, true)
    }
  } finally {
    if (session === state.session) {
      state.saving = false
      if (form.isConnected) setFormSaving(form, false, submitter)
    }
  }
}

async function submitWage(form) {
  const fields = Object.fromEntries(new FormData(form))
  const session = state.session
  state.wageId ||= crypto.randomUUID()
  state.wageCreatedAt ||= new Date().toISOString()
  state.saving = true
  setFormSaving(form, true)
  showSaveStatus('wage-status', '이번 주 활동을 저장하고 있어요…')
  try {
    const record = await saveWageEntry({ id: state.wageId, user: state.user, fields, clientCreatedAt: state.wageCreatedAt })
    if (session !== state.session) return
    state.wages = [record, ...state.wages.filter(row => row.id !== record.id)]
      .sort((a, b) => b.date.localeCompare(a.date) || b.clientCreatedAt.localeCompare(a.clientCreatedAt))
    state.wageId = null
    state.wageCreatedAt = null
    state.wageDraft = null
    state.wageMessage = '주급 기록을 저장했어요. 다음 기록도 이어서 남길 수 있어요.'
    form.reset()
    showSaveStatus('wage-status', state.wageMessage)
    updateWageList()
  } catch (error) {
    if (session === state.session) showSaveStatus('wage-status', `${firebaseErrorMessage(error)} 입력한 내용은 그대로 있어요.`, true)
  } finally {
    if (session === state.session) {
      state.saving = false
      if (form.isConnected) setFormSaving(form, false)
    }
  }
}

app.addEventListener('load', event => {
  if (event.target.matches('.poem-helper-avatar img')) event.target.parentElement.classList.add('is-ready')
}, true)

app.addEventListener('input', event => {
  const target = event.target
  if (target.id === 'poem-metaphor-pending' || target.form?.id === 'poem-helper-form') state.poemMetaphorPending = target.value
  if (target.id === 'poem-free-prompt' && state.poemCards) {
    setPoemFreePrompt(target.value)
  }
  if (target.form?.id === 'poem-notebook-form') {
    state.poemNotebook[target.name] = target.value
    state.poemBrainstorm.direction = ''
    app.querySelector('.poem-brainstorm-direction')?.remove()
    const summary = app.querySelector('[data-action="poem-brainstorm-direction"]')
    if (summary) summary.disabled = !hasPoemNotes()
  }
  if (target.id === 'poem-title') {
    state.poemDraft.title = target.value
    const previewTitle = app.querySelector('#poem-preview-title')
    if (previewTitle) previewTitle.textContent = target.value || '나의 시'
  }
  if (target.id === 'activity-date' && target.value) state.activityDate = target.value
  const scrapFieldIds = { 'poem-author': 'author', 'poem-source-title': 'sourceTitle', 'poem-source-page': 'sourcePage', 'poem-favorite-quote': 'favoriteQuote', 'poem-reflection': 'reflection' }
  if (scrapFieldIds[target.id]) state.scrapDraft[scrapFieldIds[target.id]] = target.value
  if (target.id === 'poem-body') {
    state.poemDraft.body = target.value
    if (state.poemMode === 'scrap') state.scrapDraft.body = target.value
    const body = target.value
    const lines = body ? body.split('\n').length : 0
    const stanzas = body.trim() ? body.trim().split(/\n\s*\n/).length : 0
    const characters = Array.from(body).length
    const noSpaces = Array.from(body.replace(/\s/g, '')).length
    app.querySelector('#poem-preview').innerHTML = highlightPoem(body) || '<span class="small-note">여기에 시가 미리 보여요.</span>'
    app.querySelector('#poem-counts').innerHTML = `<span>${stanzas}연</span><span>${lines}행</span><span>${characters}자 · 공백 제외 ${noSpaces}자</span>`
  }
  if (target.id === 'poem-api-key') state.poemApiKeyDraft = target.value
})

app.addEventListener('change', event => {
  const target = event.target
  if (target.id === 'activity-date' && target.value) state.activityDate = target.value
  if (target.id === 'poem-artwork-file') selectPoemArtwork(target)
  if (target.dataset.rankPoem) changePoemRank(target.dataset.rankPoem, target.value ? Number(target.value) : null)
})

app.addEventListener('click', async event => {
  if ((state.saving || state.busy) && event.target.closest('a,button')) {
    event.preventDefault()
    return
  }
  if (!state.user) return
  if (event.target.matches('[data-writer-backdrop]')) { state.writerQuizOpen = false; render(); return }
  const metaphorButton = event.target.closest('[data-metaphor-send]')
  if (metaphorButton && state.view === 'poem-cards') {
    const item = state.poemMetaphorItems.find(saved => saved.id === metaphorButton.dataset.metaphorId)
    if (!item) return
    const line = poemMetaphorLine(item)
    if (metaphorButton.dataset.metaphorSend === 'poem') {
      const current = state.poemDraft.body
      state.poemDraft.body = current ? `${current}${current.endsWith('\n') ? '' : '\n'}${line}` : line
      state.poemMetaphorNotice = `“${item.text}”를 시의 첫 표현으로 가져왔어요. 이어서 내 말을 적어 보세요.`
      state.view = 'poem-write'
      render()
      app.querySelector('#poem-body')?.focus({ preventScroll: true })
    } else {
      state.poemMetaphorPending = `“${item.text}”를 보고 떠오르는 내 기억이나 기분을 묻는 질문을 만들어 줘.\n힌트: ${item.hint || poemMetaphorHint(item)}`
      state.poemMetaphorNotice = `“${item.text}”를 책책이 질문 초안으로 보냈어요.`
      state.poemHelperOpen = true
      state.view = 'poem-write'
      render()
      app.querySelector('#poem-helper-form textarea, #poem-metaphor-pending')?.focus({ preventScroll: true })
    }
    return
  }
  const categoryButton = event.target.closest('[data-category]')
  if (categoryButton) { state.category = categoryButton.dataset.category; render(); return }
  const writerAnswer = event.target.closest('[data-writer-answer]')
  if (writerAnswer && ['choose', 'poem-choice'].includes(state.view) && state.writerQuizOpen) {
    state.writerQuizAnswers.push(writerAnswer.dataset.writerAnswer)
    state.writerQuizQuestion += 1
    if (state.writerQuizQuestion >= WRITER_QUESTIONS.length) {
      state.writerType = writerTypeFromAnswers(state.writerQuizAnswers)
      state.writerQuizSaving = !isDemoUser(state.user)
      state.writerQuizError = ''
      const user = state.user
      const session = state.session
      render()
      if (!isDemoUser(user)) {
        try { await saveWriterType(user, state.writerType) }
        catch (error) { state.writerQuizError = firebaseErrorMessage(error) }
        finally { state.writerQuizSaving = false }
        if (state.user?.uid === user.uid && state.session === session && ['choose', 'poem-choice'].includes(state.view) && state.writerQuizOpen) render()
      }
    } else render()
    return
  }
  const cardButton = event.target.closest('[data-select-card], [data-card-step]')
  if (cardButton && state.view === 'poem-cards') {
    const key = cardButton.dataset.selectCard || cardButton.dataset.seedCard
    const card = state.poemCards[key]
    const options = poemCardOptions[key]
    if (!card) return

    const previous = poemCardContext()
    if (cardButton.dataset.selectCard) {
      card.selectedValue = card.selectedValue === card.value ? null : card.value
    } else {
      const current = options.indexOf(card.value)
      const step = cardButton.dataset.cardStep === '-1' ? -1 : 1
      const next = current < 0 ? (step < 0 ? options.length - 1 : 0)
        : (current + step + options.length) % options.length
      card.value = options[next]
    }
    const updated = poemCardContext()
    if (previous.hasSelection !== updated.hasSelection || Object.keys(poemCardLabels).some(id => previous[id] !== updated[id])) {
      state.poemBrainstorm.field = null
      state.poemBrainstorm.direction = ''
    }
    updatePoemCard(cardButton.closest('.poem-prompt-card').querySelector('[data-select-card]'))
    return
  }
  const actionButton = event.target.closest('[data-action]')
  if (!actionButton) return
  const action = actionButton.dataset.action
  if (action === 'writer-quiz-open') {
    state.writerQuizOpen = true; state.writerQuizQuestion = 0; state.writerQuizAnswers = []; state.writerQuizSaving = false; state.writerQuizError = ''; render(); return
  }
  if (action === 'writer-quiz-close') { state.writerQuizOpen = false; render(); return }
  if (action === 'writer-quiz-retry' && state.writerType && !isDemoUser(state.user)) {
    const user = state.user; const session = state.session
    state.writerQuizSaving = true; state.writerQuizError = ''; render()
    try { await saveWriterType(user, state.writerType) }
    catch (error) { state.writerQuizError = firebaseErrorMessage(error) }
    finally { state.writerQuizSaving = false }
    if (state.user?.uid === user.uid && state.session === session && ['choose', 'poem-choice'].includes(state.view) && state.writerQuizOpen) render()
    return
  }
  if (action.startsWith('poem-diary-') && !classFeatures?.showRecentDiary) return
  if (action.startsWith('poem-brainstorm-') && !classFeatures?.enablePoemHelper) return
  if (action === 'choose') { resetActivity(); state.view = 'choose'; render() }
  if (action === 'prepare') { state.view = state.category === 'poem' ? 'poem-choice' : 'setup'; render() }
  if (action === 'poem-choice') { state.view = 'poem-choice'; render() }
  if (action === 'poem-scrap') {
    clearPoemArtwork()
    state.editingPoem = null
    state.poemMode = 'scrap'
    state.activityDate = todayInKorea()
    state.scrapDraft = { title: '', author: '', sourceTitle: '', sourcePage: '', body: '', favoriteQuote: '', reflection: '' }
    state.poemDraft = { title: '', body: '' }
    state.activityDraft = null; state.activityId = null; state.activityCreatedAt = null; state.messages = []; state.exchanges = 0
    state.view = 'poem-scrap'; render(); return
  }
  if (action === 'poem-scrap-art') {
    rememberDrafts()
    const draft = state.scrapDraft
    const error = document.querySelector('#poem-scrap-error')
    if (!draft.title.trim() || !draft.author.trim() || !draft.body.trim()) {
      error.textContent = '시 제목, 시인, 시 본문을 적어 주세요.'; error.classList.add('is-error'); return
    }
    state.poemDraft = { title: draft.title.trim(), body: draft.body }
    state.activityDraft = { fields: { ...draft }, drawing: state.activityDraft?.drawing || null }
    state.view = 'poem-art'; render(); return
  }
  if (action === 'existing-poems') {
    openPoemArchive()
    return
  }
  if (action === 'poem-rank-retry') {
    loadPoemRankings()
    renderExistingPoems()
    return
  }
  if (action === 'poem-archive-mode') {
    state.poemArchiveMode = actionButton.dataset.mode === 'anthology' ? 'anthology' : 'all'
    renderExistingPoems()
    app.querySelector(`[data-mode="${state.poemArchiveMode}"]`)?.focus()
    return
  }
  if (action === 'edit-poem') {
    startPoemEdit(actionButton.dataset.poemId)
    return
  }
  if (action === 'cancel-poem-edit') {
    clearPoemArtwork()
    state.editingPoem = null
    openPoemArchive()
    return
  }
  if (action === 'poem-artwork-remove') {
    clearPoemArtwork()
    updatePoemArtwork()
    return
  }
  if (action === 'new-poem') {
    clearPoemArtwork()
    state.editingPoem = null
    state.category = 'poem'
    state.activityDate = todayInKorea()
    state.poemMode = 'creation'
    state.poemCards = null
    state.poemNotebook = {}
    state.poemDraft = { title: '', body: '' }
    state.activityDraft = null
    state.activityId = null
    state.activityCreatedAt = null
    state.key = ''
    state.messages = []
    state.exchanges = 0
    state.poemHelperError = ''
    state.poemApiKeyDraft = ''
    state.busy = false
    state.poemHelperOpen = false
    ensurePoemStudio()
    state.view = 'poem-cards'
    render()
    return
  }
  if (action === 'poem-diary-retry') {
    loadPoemRecords()
    renderPoemDiary()
    return
  }
  if (action === 'poem-diary-use') {
    const diary = latestPoemDiary()
    if (!diary || diary.id !== actionButton.dataset.diaryId) return

    const field = app.querySelector('#poem-free-prompt')
    const excerpt = diaryExcerpt(diary)
    const alreadyAdded = field.value.split('\n').some(line => line.trim() === excerpt)
    if (!alreadyAdded) {
      const notes = field.value
      field.value = notes && !notes.endsWith('\n') ? `${notes}\n${excerpt}` : notes + excerpt
      setPoemFreePrompt(field.value)
      field.focus({ preventScroll: true })
    }
    app.querySelector('#poem-diary-status').textContent = alreadyAdded ? '이미 자유 시상에 담았어요.' : '자유 시상에 담았어요.'
    return
  }
  if (action === 'poem-explore') {
    return explorePoemSpace(actionButton.dataset.exploreTheme, actionButton.dataset.exploreWeather === 'rain')
  }
  if (action === 'poem-notebook') { setPoemFreePrompt(app.querySelector('#poem-free-prompt').value); state.view = 'poem-notebook'; render() }
  if (action === 'poem-cards-back') { rememberPoemNotebook(); state.view = 'poem-cards'; render() }
  if (action === 'poem-brainstorm-start') return advancePoemBrainstorm()
  if (action === 'poem-brainstorm-skip') {
    const chat = state.poemBrainstorm
    if (!chat.field) return
    chat.skipped.add(chat.field)
    recordPoemNotebookMessage('user', '이 질문 건너뛰기')
    return advancePoemBrainstorm()
  }
  if (action === 'poem-brainstorm-direction') {
    recordPoemNotebookMessage('user', actionButton.textContent.trim(), 'direction')
    return advancePoemBrainstorm({ summarize: true })
  }
  if (action === 'poem-write') {
    rememberPoemNotebook()
    const chat = state.poemBrainstorm
    if (classFeatures?.enablePoemHelper && !chat.direction && hasPoemNotes() && state.messages.some(message => message.stage === 'notebook')) {
      const session = state.session
      await advancePoemBrainstorm({ summarize: true })
      if (session !== state.session || state.view !== 'poem-notebook' || chat !== state.poemBrainstorm) return
    }
    state.view = 'poem-write'
    render()
    return
  }
  if (action === 'poem-notebook-back') { state.poemDraft.title = document.querySelector('#poem-title')?.value || ''; state.poemDraft.body = document.querySelector('#poem-body')?.value || ''; state.view = 'poem-notebook'; render() }
  if (action === 'poem-art') {
    state.poemDraft.title = document.querySelector('#poem-title')?.value.trim() || ''
    state.poemDraft.body = document.querySelector('#poem-body')?.value || ''
    if (!state.poemDraft.title || !state.poemDraft.body.trim()) {
      showSaveStatus('entry-status', '시 제목과 본문을 먼저 적어 주세요.', true)
      return
    }
    state.activityDraft = { fields: { title: state.poemDraft.title, body: state.poemDraft.body }, drawing: state.activityDraft?.drawing || null }
    state.view = 'poem-art'
    render()
  }
  if (action === 'poem-write-back') { state.activityDraft = { fields: { title: state.poemDraft.title, body: state.poemDraft.body }, drawing: canvasController?.capture() || null }; state.view = 'poem-write'; render() }
  if (action === 'poem-scrap-back') { state.activityDraft = { fields: { ...state.scrapDraft }, drawing: canvasController?.capture() || null }; state.view = 'poem-scrap'; render() }
  if (action === 'poem-ai-connect') {
    const key = document.querySelector('#poem-api-key')?.value.trim() || ''
    state.poemApiKeyDraft = key
    state.poemHelperOpen = true
    if (!key) { state.poemHelperError = `${poemHelperName}와 이야기하려면 API 키를 입력해 주세요. 시 쓰기는 계속할 수 있어요.`; renderPoemWrite(); return }
    const session = state.session
    const seeds = poemContextFields()
    const seedList = [seeds.scene, seeds.moodSeed, seeds.object, seeds.freePrompt].filter(Boolean).join(', ')
    state.busy = true
    state.poemHelperError = ''
    renderPoemWrite()
    try {
      const greeting = await askOpenAI(key, [{ role: 'user', text: `나는 지금 시를 쓰고 있어요. 시상은 ${seedList}이고 수첩 메모는 ${Object.values(state.poemNotebook).filter(Boolean).join(', ')}예요. 완성된 시를 대신 쓰지 말고, 내가 다음 행을 떠올릴 수 있게 열린 질문 하나만 해 주세요.` }])
      if (session !== state.session) return
      state.key = key
      state.messages.push({ role: 'assistant', text: greeting })
      state.busy = false
      renderPoemWrite()
    } catch (error) {
      if (session === state.session) { state.busy = false; state.poemHelperError = errorHint(error); renderPoemWrite() }
    }
  }
  if (action === 'wage' && state.view !== 'wage') {
    rememberDrafts()
    state.wageReturnView = state.view
    state.view = 'wage'
    render()
  }
  if (action === 'return-activity') { rememberDrafts(); state.view = state.wageReturnView; render() }
  if (action === 'retry-wages') subscribeToWages()
  if (action === 'verify-key') {
    const key = document.querySelector('#api-key').value.trim()
    if (!key) { renderKeySetup('API 키를 입력해 주세요.'); return }
    const session = state.session
    state.busy = true; renderKeySetup()
    try {
      const greeting = await askOpenAI(key, [{ role: 'user', text: '오늘의 대화를 시작해 줘. 짧은 인사와 질문 하나를 해줘.' }])
      if (session !== state.session) return
      state.key = key; state.messages = [{ role: 'assistant', text: greeting }]; state.exchanges = 0; state.view = 'chat'; state.busy = false; render()
    } catch (error) { if (session === state.session) { state.busy = false; renderKeySetup(errorHint(error)) } }
  }
  if (action === 'finish-chat' && state.exchanges >= 3 && !state.busy) { state.view = 'editor'; render() }
})

app.addEventListener('submit', async event => {
  event.preventDefault()
  if (state.saving || state.busy || !state.user) return
  if (event.target.id === 'entry-form') return submitActivity(event.target, event.submitter)
  if (event.target.id === 'wage-form') return submitWage(event.target)
  if (event.target.id === 'poem-brainstorm-form') {
    if (!classFeatures?.enablePoemHelper) return
    const answer = new FormData(event.target).get('answer')?.trim()
    const chat = state.poemBrainstorm
    const id = chat.field
    if (!id || !answer) return

    const field = app.querySelector('#poem-notebook-form').elements.namedItem(id)
    const current = field.value.trim()
    field.value = current && current !== answer ? `${current}\n${answer}` : answer
    chat.direction = ''
    recordPoemNotebookMessage('user', answer)
    return advancePoemBrainstorm({ answered: id })
  }
  if (event.target.id === 'poem-helper-form') {
    const text = new FormData(event.target).get('message')?.trim()
    if (!text || !state.key || state.busy) return
    const session = state.session
    const prompt = { role: 'user', text }
    state.messages.push(prompt)
    state.busy = true
    state.poemHelperOpen = true
    renderPoemWrite()
    try {
      const answer = await askOpenAI(state.key, poemWritingMessages())
      if (session !== state.session) return
      state.messages.push({ role: 'assistant', text: answer })
      state.busy = false
      state.poemHelperError = ''
      renderPoemWrite()
    } catch (error) {
      if (session === state.session) {
        prompt.failed = true
        state.busy = false
        state.poemHelperError = errorHint(error)
        renderPoemWrite()
        app.querySelector('#poem-helper-form textarea').value = text
      }
    }
    return
  }
  if (event.target.id === 'chat-form') {
    const input = event.target.querySelector('#chat-input')
    const text = input.value.trim()
    if (!text || state.busy || state.exchanges >= 7) return
    const session = state.session
    state.messages.push({ role: 'user', text }); state.busy = true; render()
    try {
      const answer = await askOpenAI(state.key, state.messages)
      if (session !== state.session) return
      state.messages.push({ role: 'assistant', text: answer }); state.exchanges += 1; state.busy = false; render()
    } catch (error) {
      if (session === state.session) {
        state.messages.pop(); state.busy = false; render(errorHint(error))
        document.querySelector('#chat-input').value = text
      }
    }
  }
})

window.addEventListener('beforeunload', event => {
  if (state.saving) { event.preventDefault(); event.returnValue = '' }
})

function applyClassFeatures(features) {
  const previous = classFeatures
  classFeatures = features
  if (previous?.showRecentDiary !== features?.showRecentDiary && state.user && state.view === 'poem-cards') {
    if (features?.showRecentDiary) loadPoemRecords()
    renderPoemDiary()
  }
  if (previous?.enablePoemHelper !== features?.enablePoemHelper) {
    if (!features?.enablePoemHelper) cancelPoemBrainstorm()
    if (state.view === 'poem-notebook') renderPoemBrainstorm()
  }
}

watchClassFeatures(applyClassFeatures, () => applyClassFeatures(isLocalDemoUser(state.user) ? classFeatureDefaults : null))
render()

if (auth) {
  onAuthStateChanged(auth, firebaseUser => {
    if (firebaseUser) clearLocalDemoSession()
    const user = firebaseUser || (isLocalDemoSession() ? createLocalDemoUser() : null)
    if (isLocalDemoUser(user)) classFeatures = classFeatureDefaults
    const changed = !state.authReady || state.user?.uid !== user?.uid
    state.authReady = true
    if (!changed) { state.user = user; return }
    stopWageListener()
    state.session += 1
    state.user = user
    state.poemMetaphorItems = []
    state.poemMetaphorPending = ''
    state.poemMetaphorNotice = ''
    state.writerType = null
    state.writerQuizOpen = false
    state.writerQuizQuestion = 0
    state.writerQuizAnswers = []
    state.writerQuizSaving = false
    state.writerQuizError = ''
    if (user) {
      const writerSession = state.session
      getMyWriterType(user).then(writerType => {
        if (state.user?.uid !== user.uid || state.session !== writerSession) return
        state.writerType = writerType
        if (state.view === 'choose') render()
      }).catch(error => console.error('Writer type lookup failed:', error))
    }
    if (user) ensureStudentProfile(user).catch(error => console.error('Student profile initialization failed:', error))
    state.saving = false
    state.busy = false
    state.wages = []
    state.wagesError = ''
    state.wagesFromCache = false
    state.wageDraft = null
    state.wageId = null
    state.wageCreatedAt = null
    state.wageMessage = ''
    state.wageReturnView = 'choose'
    const params = new URLSearchParams(window.location.search)
    const requestedCategory = params.get('category')
    state.category = Object.hasOwn(categories, requestedCategory) ? requestedCategory : 'character'
    state.view = params.get('view') === 'wage' ? 'wage' : requestedCategory === 'poem' ? 'poem-choice' : 'choose'
    resetActivity()
    if (user && requestedCategory === 'poem' && params.get('view') === 'poem-existing') openPoemArchive()
    else render()
    if (user) subscribeToWages()
  }, () => renderAuthNotice('로그인 정보를 확인하지 못했어요. 처음 화면에서 다시 로그인해 주세요.'))
} else {
  state.authReady = true
  renderAuthNotice('Firebase 설정을 확인하지 못했어요. 설정 후 다시 접속해 주세요.')
}

if (!auth && isLocalDemoSession()) {
  state.authReady = true
  state.user = createLocalDemoUser()
  classFeatures = classFeatureDefaults
  const params = new URLSearchParams(window.location.search)
  state.category = 'poem'
  state.view = params.get('view') === 'wage' ? 'wage' : 'poem-choice'
  resetActivity()
  render()
  subscribeToWages()
}
