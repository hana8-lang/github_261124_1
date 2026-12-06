import './styles.css'
import './badges.css'
import './poem.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { ensureStudentProfile, firebaseErrorMessage, saveActivity, saveWageEntry, watchMyActivities, watchMyBadge, watchWageEntries } from './studentRepository.js'
import { setupDrawingCanvas } from './drawingCanvas.js'
import { renderBadge, studentBadgeIds } from './badges.js'
import { inspectPoemForReview } from './contentReview.js'

const categories = {
  character: { label: '인성보감', icon: '♡', title: '오늘의 배움과 마음 다짐', hint: '오늘 새롭게 배운 것과 내일 실천하고 싶은 마음을 적어봐요.', fields: [['learning', '오늘의 배움', '오늘 새롭게 알게 된 것이나 기억에 남는 배움은 무엇인가요?', 'textarea'], ['promise', '마음 다짐', '내일 내가 해보고 싶은 작은 다짐을 적어봐요.', 'textarea']], art: '오늘의 마음 그림' },
  diary: { label: '일기', icon: '✎', title: '오늘의 일기', hint: '오늘을 떠올리며 기억하고 싶은 장면을 적어봐요.', fields: [['title', '일기 제목', '오늘 하루를 한마디로 표현한다면?', 'text'], ['body', '일기', '오늘 있었던 일과 그때의 마음을 자유롭게 적어봐요.', 'textarea']], art: '오늘의 장면 그림' },
  poem: { label: '시모음', icon: '❋', title: '나의 시 한 편', hint: '오늘의 느낌을 나만의 말과 리듬으로 담아봐요.', fields: [['title', '시 제목', '시의 제목을 지어봐요.', 'text'], ['body', '시', '짧은 시도 좋아요. 마음에 떠오르는 말을 적어봐요.', 'textarea']], art: '나의 시화' },
  review: { label: '복습공책', icon: '▤', title: '오늘 배운 것 복습하기', hint: '오늘 배운 내용을 다시 정리하고, 개념을 그림으로 나타내봐요.', fields: [['subject', '과목', '예: 과학', 'text'], ['unit', '단원명', '예: 식물의 한살이', 'text'], ['body', '배운 내용·어휘', '핵심 내용과 새로 배운 낱말을 정리해봐요.', 'textarea']], art: '개념 그림' },
}

const app = document.querySelector('#student-app')
const todayInKorea = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const state = {
  view: 'choose', category: 'character', key: '', messages: [], exchanges: 0, busy: false,
  user: null, authReady: false, session: 0, saving: false,
  wages: [], wagesLoading: true, wagesError: '', wagesFromCache: false, wageMessage: '',
  wageDraft: null, wageId: null, wageCreatedAt: null, wageReturnView: 'choose',
  activityDraft: null, activityId: null, activityCreatedAt: null,
  poemCards: null, poemNotebook: {}, poemDraft: { title: '', body: '' }, poemRecords: [],
  poemRecordsLoading: false, poemRecordsError: '', poemRecordsLoaded: false,
  poemHelperError: '', poemApiKeyDraft: '', poemHelperOpen: false,
  poemMode: 'creation', scrapDraft: { title: '', author: '', sourceTitle: '', sourcePage: '', body: '', favoriteQuote: '', reflection: '' },
  activityDate: todayInKorea(),
}
let canvasController = null
let stopWageListener = () => {}
let stopBadgeListener = () => {}
let stopPoemListener = () => {}
const safe = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function shell(content) {
  canvasController?.dispose()
  canvasController = null
  stopBadgeListener()
  app.innerHTML = `<header class="topbar"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a><nav class="student-nav">${state.user ? `<span class="student-user">${safe(state.user.displayName || state.user.email || '학생')}님</span>` : ''}<a href="/">처음 화면</a>${state.user ? '<button type="button" class="text-nav" data-action="wage">주급기입장 <span aria-hidden="true">→</span></button>' : ''}</nav></header><main class="student-main">${content}</main><footer><span>인성보감</span><span>오늘의 배움과 마음을 기록해요</span></footer>`
  if (state.user) {
    const userLabel = app.querySelector('.student-user')
    const profile = document.createElement('a')
    profile.href = '/mypage.html'
    profile.className = 'student-user profile-link'
    profile.textContent = userLabel.textContent
    const badgeShelf = document.createElement('span')
    badgeShelf.className = 'header-badges'
    profile.append(badgeShelf)
    userLabel.replaceWith(profile)
    stopBadgeListener = watchMyBadge(state.user, badge => {
      badgeShelf.innerHTML = studentBadgeIds(badge).map(id => renderBadge(id, { compact: true })).join('')
    }, error => console.error('Badge lookup failed:', error))
    const rolesLink = document.createElement('a')
    rolesLink.href = '/roles.html'
    rolesLink.textContent = '1인 1역'
    app.querySelector('.student-nav').append(rolesLink)
  }
}

function renderAuthNotice(message) {
  shell(`<section class="key-card"><p class="eyebrow">MY LEARNING JOURNAL</p><h1>나의 기록을<br><span>안전하게 모아요.</span></h1><p class="editor-hint" role="status">${safe(message)}</p><a class="button button-primary" href="/">처음 화면으로 가기 →</a></section>`)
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
const poemNotebookFields = [
  ['visible', '보이는 것', '빛, 색, 모양 가운데 눈에 남은 것'],
  ['sounds', '들리는 것', '가까이 또는 멀리서 들리는 소리'],
  ['smellTaste', '냄새와 맛', '떠오르는 향기나 맛'],
  ['touch', '만져지는 것', '온도, 감촉, 무게'],
  ['metaphor', '비유', '무엇을 무엇처럼 느꼈나요?'],
  ['repeat', '반복어', '시에서 다시 들려주고 싶은 말'],
  ['mood', '마음 메모', '그 장면에서 느낀 마음'],
]

function ensurePoemStudio() {
  if (state.poemCards) return
  state.poemCards = Object.fromEntries(Object.entries(poemCardOptions).map(([key, options]) => [key, {
    value: options[Math.floor(Math.random() * options.length)], locked: false,
  }]))
  state.poemNotebook = Object.fromEntries(poemNotebookFields.map(([key]) => [key, '']))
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
  poemFrame('', `<header class="poem-stage-heading"><p class="eyebrow">POEM NOTEBOOK</p><h1>오늘은 어떤 시를 만나 볼까요?</h1><p>전에 쓴 시를 다시 읽거나, 새 장면에서 나만의 시를 시작해요.</p></header>
    <div class="poem-choice-grid"><article class="poem-choice-card"><span class="poem-ornament" aria-hidden="true">▤</span><h2>기존 시</h2><p>좋아하는 시를 옮겨 적고, 마음에 남은 구절과 생각을 기록해요.</p><button class="button button-secondary" type="button" data-action="poem-scrap">시 스크랩하기</button><button class="link-button poem-archive-link" type="button" data-action="existing-poems">내가 모은 시 보기</button></article>
    <article class="poem-choice-card"><span class="poem-ornament warm" aria-hidden="true">✿</span><h2>창작 시</h2><p>시상 카드와 감각 수첩을 따라가며 새 시를 지어요.</p><button class="button button-primary" type="button" data-action="new-poem">새 시 짓기</button></article></div>
    <div class="poem-stage-actions"><button class="link-button" type="button" data-action="choose">다른 활동 보기</button><a class="link-button" href="/mypage.html">마이페이지</a></div>`)
}

function renderExistingPoems() {
  const cards = state.poemRecords.filter(record => record.category === 'poem')
  const content = state.poemRecordsLoading
    ? '<div class="poem-existing-loading">시를 모아오고 있어요.</div>'
    : state.poemRecordsError
      ? `<p class="poem-error" role="status">${safe(state.poemRecordsError)}</p>`
      : cards.length ? `<div class="poem-existing-list">${cards.map(record => {
        const body = record.fields?.body || ''
        const date = record.createdAt?.toDate?.() || new Date(record.clientCreatedAt || '')
        const dateText = Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(date)
        return `<article class="poem-existing-card"><p class="eyebrow">${safe(dateText)}</p><h3>${safe(record.fields?.title || record.title || '나의 시')}</h3><p>${safe(body)}</p>${record.drawing?.downloadURL ? `<img src="${safe(record.drawing.downloadURL)}" alt="${safe(record.fields?.title || '시화')} 시화">` : ''}</article>`
      }).join('')}</div>` : '<div class="empty-state"><span>✿</span><p>아직 저장한 시가 없어요.<br>첫 시를 함께 지어 볼까요?</p></div>'
  poemFrame('', `<header class="poem-stage-heading"><p class="eyebrow">MY POEMS</p><h1>내가 써 온 시</h1><p>시와 시화는 날짜순으로 이곳에 모여요.</p></header>${content}<div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-choice">시 고르기로 돌아가기</button><button class="button button-primary" type="button" data-action="new-poem">새 시 짓기</button></div>`)
}

function loadExistingPoems() {
  stopPoemListener()
  state.poemRecordsLoading = true
  state.poemRecordsError = ''
  renderExistingPoems()
  stopPoemListener = watchMyActivities(state.user, records => {
    state.poemRecords = records
    state.poemRecordsLoading = false
    state.poemRecordsLoaded = true
    if (state.view === 'poem-existing') renderExistingPoems()
  }, error => {
    state.poemRecordsLoading = false
    state.poemRecordsError = firebaseErrorMessage(error)
    if (state.view === 'poem-existing') renderExistingPoems()
  })
}

function renderPoemCards() {
  ensurePoemStudio()
  const cardRows = Object.entries(poemCardOptions).map(([key, options]) => {
    const card = state.poemCards[key]
    return `<article class="poem-prompt-card"><h3>${poemCardLabels[key]}</h3><div class="poem-prompt-value">${safe(card.value)}</div><div class="poem-prompt-actions"><button class="tool-button" type="button" data-redraw="${key}" ${card.locked ? 'disabled' : ''}>다시 뽑기</button><button class="tool-button" type="button" data-lock="${key}" aria-pressed="${card.locked}">${card.locked ? '잠금 해제' : '이 카드 잠그기'}</button></div></article>`
  }).join('')
  poemFrame('poem-cards', `<header class="poem-stage-heading"><p class="eyebrow">01 · POEM SEEDS</p><h1>시상 카드를 펼쳐 봐요</h1><p>마음에 드는 카드는 잠그고, 다른 카드는 다시 뽑아도 좋아요.</p></header><section class="poem-work-card"><div class="poem-prompts">${cardRows}</div><label class="poem-free-prompt">나만의 자유 시상<textarea id="poem-free-prompt" placeholder="카드에 없는 장면이나 단어를 더 적어도 좋아요.">${safe(state.poemCards.free || '')}</textarea></label><div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-choice">뒤로</button><button class="button button-primary" type="button" data-action="poem-notebook">시 수첩 펼치기 →</button></div></section>`)
}

function rememberPoemNotebook() {
  const form = app.querySelector('#poem-notebook-form')
  if (form) state.poemNotebook = { ...state.poemNotebook, ...Object.fromEntries(new FormData(form)) }
}

function renderPoemNotebook() {
  ensurePoemStudio()
  const fields = poemNotebookFields.map(([id, label, placeholder]) => `<label class="poem-note-field ${id === 'mood' ? 'full' : ''}">${label}<textarea name="${id}" placeholder="${placeholder}">${safe(state.poemNotebook[id] || '')}</textarea></label>`).join('')
  poemFrame('poem-notebook', `<header class="poem-stage-heading"><p class="eyebrow">02 · SENSE NOTEBOOK</p><h1>시 수첩에 감각을 모아요</h1><p>한두 낱말만 적어도 괜찮아요. 빈칸은 건너뛰어도 돼요.</p></header><section class="poem-work-card"><div class="poem-draft-summary"><h3>내가 고른 시상</h3><p>장면 · ${safe(state.poemCards.scene.value)} / 마음 · ${safe(state.poemCards.mood.value)} / 사물 · ${safe(state.poemCards.object.value)}</p>${state.poemCards.free ? `<p>나만의 시상 · ${safe(state.poemCards.free)}</p>` : ''}</div><form id="poem-notebook-form" class="poem-notebook-grid">${fields}</form><div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-cards-back">시상 카드로</button><button class="button button-primary" type="button" data-action="poem-write">시 쓰기 →</button></div></section>`)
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
  const cards = state.poemCards || {}
  return {
    scene: cards.scene?.value || '', moodSeed: cards.mood?.value || '', object: cards.object?.value || '', freePrompt: cards.free || '',
    senseVisible: state.poemNotebook.visible || '', senseSounds: state.poemNotebook.sounds || '',
    senseSmellTaste: state.poemNotebook.smellTaste || '', senseTouch: state.poemNotebook.touch || '',
    metaphor: state.poemNotebook.metaphor || '', refrain: state.poemNotebook.repeat || '', heartMemo: state.poemNotebook.mood || '',
  }
}

function poemHelperMarkup() {
  const chat = state.key ? `<div class="chat-stream" id="poem-helper-stream" aria-live="polite">${state.messages.map(message => `<div class="message ${message.role === 'assistant' ? 'bot-message' : 'user-message'}"><span class="message-name">${message.role === 'assistant' ? '보감이' : '나'}</span><p>${safe(message.text)}</p></div>`).join('')}${state.busy ? '<div class="message bot-message"><p class="typing">생각을 모으고 있어요…</p></div>' : ''}</div><form id="poem-helper-form" class="chat-composer"><textarea name="message" rows="2" placeholder="떠오른 시상이나 표현을 함께 살펴봐요." ${state.busy ? 'disabled' : ''}></textarea><button class="button button-secondary" type="submit" ${state.busy ? 'disabled' : ''}>보내기</button></form>`
    : `<div class="poem-ai-key"><input id="poem-api-key" type="password" autocomplete="off" placeholder="선택 사항 · OpenAI API 키" value="${safe(state.poemApiKeyDraft)}"><button class="button button-secondary" type="button" data-action="poem-ai-connect" ${state.busy ? 'disabled' : ''}>도우미 연결</button></div><p class="small-note">키를 입력하지 않아도 시상 카드, 수첩, 시 쓰기와 저장은 계속할 수 있어요. 키는 저장하지 않습니다.</p>`
  return `<details class="poem-ai-helper" ${state.poemHelperOpen ? 'open' : ''}><summary>보감이에게 시 표현을 물어보기 · 선택 도우미</summary><div class="poem-ai-content">${chat}<p class="poem-error" role="status">${safe(state.poemHelperError)}</p></div></details>`
}

function renderPoemWrite() {
  ensurePoemStudio()
  const body = state.poemDraft.body || ''
  const lines = body ? body.split('\n').length : 0
  const stanzas = body.trim() ? body.trim().split(/\n\s*\n/).length : 0
  const characters = Array.from(body).length
  const noSpaces = Array.from(body.replace(/\s/g, '')).length
  const fields = poemContextFields()
  const notes = [fields.senseVisible, fields.senseSounds, fields.senseSmellTaste, fields.senseTouch, fields.metaphor, fields.refrain, fields.heartMemo].filter(Boolean).join(' · ')
  poemFrame('poem-write', `<header class="poem-stage-heading"><p class="eyebrow">03 · WRITE YOUR POEM</p><h1>연과 행으로 시를 써요</h1><p>한 행씩 적고, 빈 줄로 연을 나눠 보세요. 시의 모양은 내가 정해요.</p></header><div class="poem-write-layout"><section class="poem-work-card"><label class="editor-field poem-write-field activity-date-field"><span>&#54876;&#46041; &#45216;&#51676;</span><input id="activity-date" type="date" value="${safe(state.activityDate)}" required></label><label class="editor-field poem-write-field"><span>시 제목</span><input id="poem-title" maxlength="80" value="${safe(state.poemDraft.title)}" placeholder="시의 제목을 지어 봐요"></label><label class="editor-field poem-write-field"><span>시 본문</span><textarea id="poem-body" placeholder="한 행씩 적고, 빈 줄로 연을 나누어 보세요.">${safe(body)}</textarea></label><div class="poem-counts" id="poem-counts"><span>${stanzas}연</span><span>${lines}행</span><span>${characters}자 · 공백 제외 ${noSpaces}자</span></div><p class="small-note">비유 표현은 살구색, 반복되는 낱말은 세이지색으로 표시해요.</p><p id="poem-write-error" class="poem-error" role="status"></p><button class="button button-primary" type="button" data-action="poem-art">시화 그리기 →</button></section><aside><h2 class="poem-preview-title" id="poem-preview-title">${safe(state.poemDraft.title || '나의 시')}</h2><div class="poem-preview" id="poem-preview">${highlightPoem(body) || '<span class="small-note">여기에 시가 미리 보여요.</span>'}</div><div class="poem-draft-summary"><h3>시 수첩 메모</h3><p>${safe(notes || '아직 적은 메모가 없어요.')}</p></div></aside></div>${poemHelperMarkup()}<div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-notebook-back">시 수첩으로</button></div>`)
  app.querySelector('#poem-api-key')?.addEventListener('input', event => { state.poemApiKeyDraft = event.target.value })
}

function renderPoemArt() {
  ensurePoemStudio()
  const isScrap = state.poemMode === 'scrap'
  if (!state.activityId) state.activityId = crypto.randomUUID()
  if (!state.activityCreatedAt) state.activityCreatedAt = new Date().toISOString()
  poemFrame('poem-art', `<header class="poem-stage-heading"><p class="eyebrow">04 · DRAW YOUR POEM</p><h1>시화로 마음을 더해요</h1><p>그림은 선택이에요. 시만 저장해도 괜찮아요.</p></header><section class="poem-work-card"><h2 class="poem-preview-title">${safe(state.poemDraft.title || '나의 시')}</h2><div class="poem-preview">${highlightPoem(state.poemDraft.body)}</div></section><form id="entry-form" class="poem-art-layout"><input type="hidden" name="title" value="${safe(state.poemDraft.title)}"><input type="hidden" name="body" value="${safe(state.poemDraft.body)}"><input type="hidden" name="activityDate" value="${safe(state.activityDate)}"><section class="drawing-card"><div class="drawing-heading"><div><p class="eyebrow">DRAW YOUR POEM</p><h2>나의 시화</h2></div><span class="drawing-badge">그림은 선택이에요</span></div><div class="canvas-tools"><label class="tool-control">색상 <input id="draw-color" type="color" value="#526b4d" aria-label="펜 색상"></label><label class="tool-control range-control">명도 <input id="draw-brightness" type="range" min="30" max="150" value="100"><output id="brightness-value">100%</output></label><label class="tool-control range-control">불투명도 <input id="draw-opacity" type="range" min="10" max="100" value="100"><output id="opacity-value">100%</output></label><label class="tool-control range-control">붓 크기 <input id="draw-size" type="range" min="1" max="40" value="6"><output id="size-value">6</output></label></div><div class="canvas-actions"><button type="button" class="tool-button" data-draw="pen" aria-pressed="true">펜</button><button type="button" class="tool-button" data-draw="eraser" aria-pressed="false">지우개</button><span class="tool-spacer"></span><button type="button" class="tool-button" data-draw="undo">실행 취소</button><button type="button" class="tool-button" data-draw="redo">다시 실행</button><button type="button" class="tool-button clear-tool" data-draw="clear">모두 지우기</button></div><div class="canvas-wrap"><canvas id="drawing-canvas" aria-label="시화를 그리는 캔버스"></canvas></div><p class="canvas-tip">손가락이나 마우스로 그려 보세요.</p><button class="button button-primary submit-button" type="submit">시와 시화 저장하기</button><p id="entry-status" class="save-status" role="status" aria-live="polite"></p></section></form><div class="poem-stage-actions"><button class="button button-secondary" type="button" data-action="poem-write-back">시 쓰기로 돌아가기</button></div>`)
  if (isScrap) {
    app.querySelector('.poem-stage-heading h1').textContent = '스크랩한 시의 장면을 그려요'
    app.querySelector('.poem-stage-heading p:last-child').textContent = '시에서 떠오른 장면을 그림으로 남겨요.'
    app.querySelector('[type="submit"]').textContent = '스크랩과 시화 저장하기'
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
  shell(`<div class="progress-label wage-navigation"><span>MY WEEKLY RECORD</span><span>나의 활동 기록</span><a class="link-button" href="/roles.html">우리 반 1인 1역</a><button type="button" class="link-button" data-action="return-activity">← 활동으로 돌아가기</button></div>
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
  return `너는 초등학생의 통합 배움·성찰 기록장 '인성보감'에서 아이의 이야기를 듣는 다정하고 안전한 대화 친구야. 오늘 활동 카테고리는 '${categories[state.category].label}'이야. 초등학생이 이해하기 쉬운 짧고 따뜻한 한국어로, 한 번에 질문 하나만 해. 답을 평가하거나 훈계하지 말고 아이의 마음을 인정해. 민감한 개인정보(이름, 학교, 주소, 연락처)를 묻지 마. 진단하거나 비밀을 약속하지 마. 아이가 위험하거나 자해 생각을 말하면 대화를 이어 캐묻지 말고 믿을 수 있는 어른에게 바로 알리도록 짧고 다정하게 말해. 카테고리 맥락에 맞는 오늘 하루 질문으로 시작해.`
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
  state.key = ''
  state.messages = []
  state.exchanges = 0
  state.activityId = null
  state.activityCreatedAt = null
  state.activityDate = todayInKorea()
  state.activityDraft = null
  state.submittedRecord = null
  state.poemCards = null
  state.poemNotebook = {}
  state.poemDraft = { title: '', body: '' }
  state.poemMode = 'creation'
  state.scrapDraft = { title: '', author: '', sourceTitle: '', sourcePage: '', body: '', favoriteQuote: '', reflection: '' }
  state.poemRecords = []
  state.poemRecordsLoaded = false
  state.poemRecordsError = ''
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

function setFormSaving(form, saving) {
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
  const submit = form.querySelector('[type="submit"]')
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

async function submitActivity(form) {
  const fields = Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]))
  if (state.category === 'poem' && state.poemMode === 'creation') Object.assign(fields, poemContextFields())
  const review = state.category === 'poem' ? inspectPoemForReview(fields) : { needsReview: false, reviewReason: '' }
  const activityDate = fields.activityDate || state.activityDate
  delete fields.activityDate
  const requiredFields = state.poemMode === 'scrap' ? [fields.title, fields.author, fields.body] : state.category === 'poem' ? [fields.title, fields.body] : Object.values(fields)
  if (requiredFields.some(value => !value)) {
    showSaveStatus('entry-status', '빈칸에 오늘의 생각을 적어 주세요.', true)
    return
  }
  const session = state.session
  const user = state.user
  state.saving = true
  setFormSaving(form, true)
  showSaveStatus('entry-status', '오늘의 기록을 준비하고 있어요…')
  try {
    const drawing = await canvasController.getPng()
    if (session !== state.session) return
    if (state.poemMode === 'scrap') fields.source = [fields.sourceTitle, fields.sourcePage].filter(Boolean).join(' · ')
    const record = await saveActivity({
      id: state.activityId, user, category: state.category, activityDate: state.category === 'poem' ? activityDate : '', categoryLabel: state.poemMode === 'scrap' ? '기존 시 스크랩' : categories[state.category].label,
      mode: state.category === 'poem' ? (state.poemMode === 'scrap' ? 'scrap' : 'creation') : '', type: state.category === 'poem' ? (state.poemMode === 'scrap' ? 'existing' : 'original') : '',
      ...review,
      fields, conversation: state.messages, turns: state.category === 'poem' ? state.messages.filter(message => message.role === 'user').length : state.exchanges, drawing,
      clientCreatedAt: state.activityCreatedAt,
      onProgress: message => { if (session === state.session) showSaveStatus('entry-status', message) },
    })
    if (session !== state.session) return
    state.submittedRecord = record
    state.activityDraft = null
    state.view = 'submitted'
    renderSubmitted(record)
  } catch (error) {
    if (session === state.session) showSaveStatus('entry-status', `${firebaseErrorMessage(error)} 작성한 글과 그림은 그대로 있어요.`, true)
  } finally {
    if (session === state.session) {
      state.saving = false
      if (form.isConnected) setFormSaving(form, false)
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

app.addEventListener('input', event => {
  const target = event.target
  if (target.id === 'poem-free-prompt' && state.poemCards) state.poemCards.free = target.value
  if (target.form?.id === 'poem-notebook-form') state.poemNotebook[target.name] = target.value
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
  if (event.target.id === 'activity-date' && event.target.value) state.activityDate = event.target.value
})

app.addEventListener('click', async event => {
  if ((state.saving || state.busy) && event.target.closest('a,button')) {
    event.preventDefault()
    return
  }
  if (!state.user) return
  const categoryButton = event.target.closest('[data-category]')
  if (categoryButton) { state.category = categoryButton.dataset.category; render(); return }
  const redrawButton = event.target.closest('[data-redraw]')
  if (redrawButton && state.poemCards) {
    const key = redrawButton.dataset.redraw
    if (!state.poemCards[key].locked) {
      const options = poemCardOptions[key].filter(value => value !== state.poemCards[key].value)
      state.poemCards[key].value = options[Math.floor(Math.random() * options.length)] || poemCardOptions[key][0]
      renderPoemCards()
    }
    return
  }
  const lockButton = event.target.closest('[data-lock]')
  if (lockButton && state.poemCards) {
    const key = lockButton.dataset.lock
    state.poemCards[key].locked = !state.poemCards[key].locked
    renderPoemCards()
    return
  }
  const actionButton = event.target.closest('[data-action]')
  if (!actionButton) return
  const action = actionButton.dataset.action
  if (action === 'choose') { resetActivity(); state.view = 'choose'; render() }
  if (action === 'prepare') { state.view = state.category === 'poem' ? 'poem-choice' : 'setup'; render() }
  if (action === 'poem-choice') { state.view = 'poem-choice'; render() }
  if (action === 'poem-scrap') {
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
    state.poemDraft = { title: draft.title.trim(), body: draft.body.trim() }
    state.activityDraft = { fields: { ...draft }, drawing: state.activityDraft?.drawing || null }
    state.view = 'poem-art'; render(); return
  }
  if (action === 'existing-poems') {
    state.view = 'poem-existing'
    if (!state.poemRecordsLoaded) loadExistingPoems()
    else renderExistingPoems()
  }
  if (action === 'new-poem') {
    stopPoemListener()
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
  }
  if (action === 'poem-notebook') { state.poemCards.free = document.querySelector('#poem-free-prompt')?.value || ''; state.view = 'poem-notebook'; render() }
  if (action === 'poem-cards-back') { rememberPoemNotebook(); state.view = 'poem-cards'; render() }
  if (action === 'poem-write') { rememberPoemNotebook(); state.view = 'poem-write'; render() }
  if (action === 'poem-notebook-back') { state.poemDraft.title = document.querySelector('#poem-title')?.value || ''; state.poemDraft.body = document.querySelector('#poem-body')?.value || ''; state.view = 'poem-notebook'; render() }
  if (action === 'poem-art') {
    state.poemDraft.title = document.querySelector('#poem-title')?.value.trim() || ''
    state.poemDraft.body = document.querySelector('#poem-body')?.value.trim() || ''
    const error = document.querySelector('#poem-write-error')
    if (!state.poemDraft.title || !state.poemDraft.body) {
      error.textContent = '시 제목과 본문을 먼저 적어 주세요.'
      error.classList.add('is-error')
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
    if (!key) { state.poemHelperError = '도우미를 쓰려면 API 키를 입력해 주세요. 시 쓰기는 키 없이 계속할 수 있어요.'; renderPoemWrite(); return }
    const session = state.session
    const seeds = poemContextFields()
    state.busy = true
    state.poemHelperError = ''
    renderPoemWrite()
    try {
      const greeting = await askOpenAI(key, [{ role: 'user', text: `나는 지금 시를 쓰고 있어요. 시상은 ${seeds.scene}, ${seeds.moodSeed}, ${seeds.object}이고 수첩 메모는 ${Object.values(state.poemNotebook).filter(Boolean).join(', ')}예요. 완성된 시를 대신 쓰지 말고, 내가 다음 행을 떠올릴 수 있게 열린 질문 하나만 해 주세요.` }])
      if (session !== state.session) return
      state.key = key
      state.messages = [{ role: 'assistant', text: greeting }]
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
  if (event.target.id === 'entry-form') return submitActivity(event.target)
  if (event.target.id === 'wage-form') return submitWage(event.target)
  if (event.target.id === 'poem-helper-form') {
    const text = new FormData(event.target).get('message')?.trim()
    if (!text || !state.key || state.busy) return
    const session = state.session
    state.messages.push({ role: 'user', text })
    state.busy = true
    state.poemHelperOpen = true
    renderPoemWrite()
    try {
      const answer = await askOpenAI(state.key, state.messages)
      if (session !== state.session) return
      state.messages.push({ role: 'assistant', text: answer })
      state.busy = false
      state.poemHelperError = ''
      renderPoemWrite()
    } catch (error) {
      if (session === state.session) {
        state.messages.pop()
        state.busy = false
        state.poemHelperError = errorHint(error)
        renderPoemWrite()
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

render()

if (auth) {
  onAuthStateChanged(auth, user => {
    const changed = !state.authReady || state.user?.uid !== user?.uid
    state.authReady = true
    if (!changed) { state.user = user; return }
    stopWageListener()
    state.session += 1
    state.user = user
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
    render()
    if (user) subscribeToWages()
  }, () => renderAuthNotice('로그인 정보를 확인하지 못했어요. 처음 화면에서 다시 로그인해 주세요.'))
} else {
  state.authReady = true
  renderAuthNotice('Firebase 설정을 확인하지 못했어요. 설정 후 다시 접속해 주세요.')
}
