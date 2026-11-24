import './styles.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { firebaseErrorMessage, saveActivity, saveWageEntry, watchWageEntries } from './studentRepository.js'
import { setupDrawingCanvas } from './drawingCanvas.js'

const categories = {
  character: { label: '인성보감', icon: '♡', title: '오늘의 배움과 마음 다짐', hint: '오늘 새롭게 배운 것과 내일 실천하고 싶은 마음을 적어봐요.', fields: [['learning', '오늘의 배움', '오늘 새롭게 알게 된 것이나 기억에 남는 배움은 무엇인가요?', 'textarea'], ['promise', '마음 다짐', '내일 내가 해보고 싶은 작은 다짐을 적어봐요.', 'textarea']], art: '오늘의 마음 그림' },
  diary: { label: '일기', icon: '✎', title: '오늘의 일기', hint: '오늘을 떠올리며 기억하고 싶은 장면을 적어봐요.', fields: [['title', '일기 제목', '오늘 하루를 한마디로 표현한다면?', 'text'], ['body', '일기', '오늘 있었던 일과 그때의 마음을 자유롭게 적어봐요.', 'textarea']], art: '오늘의 장면 그림' },
  poem: { label: '시모음', icon: '❋', title: '나의 시 한 편', hint: '오늘의 느낌을 나만의 말과 리듬으로 담아봐요.', fields: [['title', '시 제목', '시의 제목을 지어봐요.', 'text'], ['body', '시', '짧은 시도 좋아요. 마음에 떠오르는 말을 적어봐요.', 'textarea']], art: '나의 시화' },
  review: { label: '복습공책', icon: '▤', title: '오늘 배운 것 복습하기', hint: '오늘 배운 내용을 다시 정리하고, 개념을 그림으로 나타내봐요.', fields: [['subject', '과목', '예: 과학', 'text'], ['unit', '단원명', '예: 식물의 한살이', 'text'], ['body', '배운 내용·어휘', '핵심 내용과 새로 배운 낱말을 정리해봐요.', 'textarea']], art: '개념 그림' },
}

const app = document.querySelector('#student-app')
const state = {
  view: 'choose', category: 'character', key: '', messages: [], exchanges: 0, busy: false,
  user: null, authReady: false, session: 0, saving: false,
  wages: [], wagesLoading: true, wagesError: '', wagesFromCache: false, wageMessage: '',
  wageDraft: null, wageId: null, wageCreatedAt: null, wageReturnView: 'choose',
  activityDraft: null, activityId: null, activityCreatedAt: null,
}
let canvasController = null
let stopWageListener = () => {}
const safe = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function shell(content) {
  canvasController?.dispose()
  canvasController = null
  app.innerHTML = `<header class="topbar"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a><nav class="student-nav">${state.user ? `<span class="student-user">${safe(state.user.displayName || state.user.email || '학생')}님</span>` : ''}<a href="/">처음 화면</a>${state.user ? '<button type="button" class="text-nav" data-action="wage">주급기입장 <span aria-hidden="true">→</span></button>' : ''}</nav></header><main class="student-main">${content}</main><footer><span>인성보감</span><span>오늘의 배움과 마음을 기록해요</span></footer>`
}

function renderAuthNotice(message) {
  shell(`<section class="key-card"><p class="eyebrow">MY LEARNING JOURNAL</p><h1>나의 기록을<br><span>안전하게 모아요.</span></h1><p class="editor-hint" role="status">${safe(message)}</p><a class="button button-primary" href="/">처음 화면으로 가기 →</a></section>`)
}

function renderChoose() {
  shell(`<section class="student-intro"><p class="eyebrow">TODAY'S JOURNAL</p><h1>오늘은 무엇을<br><span>기록해 볼까요?</span></h1><p>하고 싶은 활동을 골라 시작해요. 먼저 다정한 챗봇과 오늘을 돌아보고, 글과 그림으로 마음을 남겨요.</p></section>
    <section class="category-grid" aria-label="활동 카테고리">${Object.entries(categories).map(([id, item]) => `<button class="category-card ${state.category === id ? 'selected' : ''}" data-category="${id}" type="button"><span class="category-symbol">${item.icon}</span><span class="category-name">${item.label}</span><span class="category-hint">${item.hint}</span><span class="category-arrow" aria-hidden="true">→</span></button>`).join('')}</section>
    <section class="start-panel"><div><p class="step-number">오늘 선택한 활동</p><h2>${categories[state.category].label}</h2><p>챗봇과 이야기한 뒤 글쓰기와 그림 그리기로 이어져요.</p></div><button class="button button-primary" data-action="prepare" type="button">활동 준비하기 <span aria-hidden="true">→</span></button></section>`)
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
  return item.fields.map(([id, label, placeholder, type]) => `<label class="editor-field"><span>${label}</span>${type === 'textarea' ? `<textarea name="${id}" rows="${id === 'body' || id === 'learning' ? 5 : 3}" placeholder="${placeholder}" required></textarea>` : `<input name="${id}" type="text" placeholder="${placeholder}" required>`}</label>`).join('')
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
  shell(`<section class="success-card"><span class="success-mark">✓</span><p class="eyebrow">TODAY'S RECORD</p><h1>오늘의 기록을<br><span>잘 남겼어요!</span></h1><p class="intro" role="status">${safe(categories[record.category].label)} 기록을 내 계정에 저장했어요.</p><div class="submitted-preview"><strong>${safe(record.title || categories[record.category].title)}</strong><p>${safe(Object.values(record.fields).filter(Boolean).join(' · ') || '글 기록')}</p>${record.drawing ? `<img class="submitted-drawing" src="${safe(record.drawing.downloadURL)}" alt="내가 제출한 그림"><span class="drawing-saved">그림도 함께 저장했어요</span>` : ''}</div><div class="actions"><button class="button button-primary" data-action="choose">다른 기록 남기기 <span aria-hidden="true">→</span></button><button class="button button-secondary" data-action="wage">주급기입장</button></div><p class="small-note">${safe(record.displayName || record.email || '학생')}님의 배움과 마음을 소중히 모았어요.</p></section>`)
}

function render(error = '') {
  if (!state.authReady) return renderAuthNotice('로그인 상태를 확인하고 있어요…')
  if (!state.user) return renderAuthNotice('처음 화면에서 Google 계정으로 로그인한 뒤 활동을 시작해 주세요.')
  if (state.view === 'choose') return renderChoose()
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
  const entry = document.querySelector('#entry-form')
  if (entry && canvasController) {
    state.activityDraft = { fields: Object.fromEntries(new FormData(entry)), drawing: canvasController.capture() }
  }
  const wage = document.querySelector('#wage-form')
  if (wage) state.wageDraft = Object.fromEntries(new FormData(wage))
}

function resetActivity() {
  state.key = ''
  state.messages = []
  state.exchanges = 0
  state.activityId = null
  state.activityCreatedAt = null
  state.activityDraft = null
  state.submittedRecord = null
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
  if (Object.values(fields).some(value => !value)) {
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
    const record = await saveActivity({
      id: state.activityId, user, category: state.category, categoryLabel: categories[state.category].label,
      fields, conversation: state.messages, turns: state.exchanges, drawing,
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

app.addEventListener('click', async event => {
  if ((state.saving || state.busy) && event.target.closest('a,button')) {
    event.preventDefault()
    return
  }
  if (!state.user) return
  const categoryButton = event.target.closest('[data-category]')
  if (categoryButton) { state.category = categoryButton.dataset.category; render(); return }
  const actionButton = event.target.closest('[data-action]')
  if (!actionButton) return
  const action = actionButton.dataset.action
  if (action === 'choose') { resetActivity(); state.view = 'choose'; render() }
  if (action === 'prepare') { state.view = 'setup'; render() }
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
    state.view = new URLSearchParams(window.location.search).get('view') === 'wage' ? 'wage' : 'choose'
    resetActivity()
    render()
    if (user) subscribeToWages()
  }, () => renderAuthNotice('로그인 정보를 확인하지 못했어요. 처음 화면에서 다시 로그인해 주세요.'))
} else {
  state.authReady = true
  renderAuthNotice('Firebase 설정을 확인하지 못했어요. 설정 후 다시 접속해 주세요.')
}
