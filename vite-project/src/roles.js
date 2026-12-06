import './styles.css'
import './roles.css'
import './badges.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isAdminUser } from './firebaseConfig.js'
import { CHARACTER_OPTIONS, CLASS_CAPACITY, DEFAULT_CHARACTER, ROLE_FIELDS, characterSVG, filterRoleProfiles, roleStats, roleStudentChoices, summarizeWages } from './rolesModel.js'
import { removeRoleProfile, rolesErrorMessage, saveRoleProfile, watchRoleBoard, watchRoleWages } from './rolesRepository.js'

const app = document.querySelector('#roles-app')
const state = {
  user: null, ready: false, profiles: [], wages: [], boardLoading: true, wagesLoading: true,
  boardError: '', wagesError: '', fromCache: false, wageCache: false,
  filters: { field: '', count: '', search: '' }, selectedUid: null, editingUid: null,
  saving: false, session: 0,
}
let stopBoard = () => {}
let stopWages = () => {}
const safe = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const number = value => new Intl.NumberFormat('ko-KR').format(value)
const ownProfile = () => state.profiles.find(profile => profile.uid === state.user?.uid)
const canEdit = profile => state.user && (isAdminUser(state.user) || profile.uid === state.user.uid)

function header() {
  return `<header class="topbar roles-topbar"><a class="brand" href="/index.html"><span class="brand-mark" aria-hidden="true">보</span><span>인성보감</span></a><nav aria-label="주요 메뉴"><a href="/index.html">홈</a><a class="button button-secondary" href="/student.html?view=wage">주급기입장</a></nav></header>`
}

function renderLogin(message = 'Google 계정으로 로그인하면 우리 반 역할을 소개하고 친구들의 설명서를 읽을 수 있어요.') {
  app.innerHTML = `${header()}<main class="roles-main"><section class="roles-login"><p class="eyebrow">OUR LITTLE COMMUNITY</p><h1>작은 역할들이 모여<br><span>우리 반을 만들어요.</span></h1><p role="status">${safe(message)}</p><a href="/index.html" class="button button-primary">로그인하러 가기</a></section></main>`
}

function renderDashboard() {
  app.innerHTML = `${header()}<main class="roles-main">
    <section class="roles-hero"><div><p class="eyebrow">OUR LITTLE COMMUNITY</p><h1>우리 반을 움직이는<br><span>스물다섯 가지 빛깔.</span></h1><p>나의 역할, 나의 방법, 그리고 다음 후배에게 건네는 이야기.<br>작은 책임을 함께 나누며 우리 반의 배움을 이어가요.</p></div><div class="roles-hero-art" aria-hidden="true"><span class="art-leaf">✳</span><span>서로 다른 역할<br>함께 자라는 우리</span><div class="hero-characters">${characterSVG(DEFAULT_CHARACTER)}${characterSVG({ hair: 'bob', expression: 'wink', accessory: 'book', background: '#f4e4d5' })}</div></div></section>
    <section class="roles-stats" aria-label="학급 역할 현황"><div><span>학급 정원</span><strong>25<small>명</small></strong></div><div><span>소개를 등록한 학생</span><strong id="role-students">—</strong></div><div><span>등록된 역할 수</span><strong id="role-total">—</strong></div><div><span>2역 겸임 학생</span><strong id="role-double">—</strong></div></section>
    <section class="roles-board" aria-labelledby="roles-board-title"><div class="roles-board-heading"><div><p class="eyebrow">ONE STUDENT, ONE RESPONSIBILITY</p><h2 id="roles-board-title">우리 반 1인 1역 소개</h2></div><button type="button" class="button button-primary" data-action="edit-own">${isAdminUser(state.user) ? '학생 카드 등록' : '내 역할 소개하기'}</button></div>
      <form id="roles-filters" class="roles-filters"><fieldset class="field-filters"><legend class="sr-only">역할 분야</legend>${[['', '전체 분야'], ...Object.entries(ROLE_FIELDS)].map(([value, label]) => `<button type="button" data-field="${value}" aria-pressed="${!value}">${label}</button>`).join('')}</fieldset><div class="role-search-row"><label><span>역할 수</span><select name="count"><option value="">전체</option><option value="1">1역</option><option value="2">2역</option></select></label><label class="role-search"><span class="sr-only">이름, 역할, 설명서 검색</span><input type="search" name="search" placeholder="이름, 역할, 설명서로 찾아보기" autocomplete="off"></label><button type="button" class="role-reset" data-action="reset-filters">필터 초기화</button></div></form>
      <div class="roles-status-row"><p id="roles-load-status" role="status" aria-live="polite"></p><span id="roles-result-count"></span></div><p id="roles-notice" class="roles-notice" role="status" aria-live="polite"></p>
      <div id="roles-grid" class="roles-grid"></div>
      <p class="roles-privacy-note">${isAdminUser(state.user) ? '선생님은 모든 학생의 주급 요약을 확인하고 역할 카드를 수정할 수 있습니다.' : '역할 소개는 함께 읽고, 주급 요약은 나와 선생님만 확인해요. 내 카드는 나와 선생님이 수정할 수 있어요.'}</p>
    </section></main><footer><span>인성보감 · 우리 반 1인 1역</span><span>작은 책임이 모여 큰 배움이 되어요.</span></footer>
    <dialog id="role-detail" class="role-dialog" aria-labelledby="role-detail-title"></dialog><dialog id="role-editor" class="role-dialog role-editor" aria-labelledby="role-editor-title"></dialog>`
  app.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('cancel', event => { if (state.saving) event.preventDefault() }))
  app.querySelector('#role-detail').addEventListener('close', () => { if (!app.querySelector('#role-detail').open) state.selectedUid = null })
  refreshBoard()
}

function wageSummary(uid) {
  if (!isAdminUser(state.user) && uid !== state.user.uid) return '<p class="wage-private">주급 요약은 본인·교사만 열람</p>'
  if (state.wagesError) return '<p class="wage-private">주급 요약 연결을 확인해 주세요.</p>'
  if (state.wagesLoading) return '<p class="wage-private">주급 요약 불러오는 중…</p>'
  const total = summarizeWages(state.wages).get(uid) || { count: 0, won: 0, points: 0 }
  return `<dl class="role-wage-summary"><div><dt>주급 기록</dt><dd>${number(total.count)}회</dd></div><div><dt>누적 주급</dt><dd>${number(total.won)}원 <span>·</span> ${number(total.points)}P</dd></div></dl>`
}

function profileCard(profile) {
  return `<article class="role-student-card"><button type="button" class="role-card-open" data-open="${safe(profile.uid)}"><span class="role-card-character">${characterSVG(profile.character)}</span><span class="role-card-name">${safe(profile.displayName)}<span class="role-count">${profile.roles.length}역</span></span><span class="role-tags">${profile.roles.map(role => `<span><strong>${safe(role.name)}</strong><small>${ROLE_FIELDS[role.field] || ''}</small></span>`).join('')}</span><span class="role-guide-preview">${safe(profile.guide || '후배에게 전할 설명서를 준비하고 있어요.')}</span><span class="role-read-more">역할 설명서 읽기</span></button><div class="role-card-bottom">${wageSummary(profile.uid)}${canEdit(profile) ? `<button type="button" class="role-edit-link" data-edit="${safe(profile.uid)}">카드 수정</button>` : ''}</div></article>`
}

function refreshBoard() {
  if (!state.user || !app.querySelector('#roles-grid')) return
  const stats = roleStats(state.profiles)
  const unknown = state.boardLoading || Boolean(state.boardError)
  app.querySelector('#role-students').innerHTML = unknown ? '—' : `${stats.students}<small> / 25명</small>`
  app.querySelector('#role-total').innerHTML = unknown ? '—' : `${stats.roles}<small>개</small>`
  app.querySelector('#role-double').innerHTML = unknown ? '—' : `${stats.doubleRoles}<small>명</small>`
  const filtered = filterRoleProfiles(state.profiles, state.filters)
  const isFiltered = Object.values(state.filters).some(Boolean)
  const status = app.querySelector('#roles-load-status')
  status.classList.toggle('is-error', Boolean(state.boardError || state.wagesError))
  status.textContent = state.boardError || state.wagesError || (state.boardLoading ? '친구들의 역할 소개를 불러오고 있어요…' : state.fromCache || state.wageCache ? '서버 연결 중이에요. 마지막으로 확인한 소개를 보여드려요.' : '서로의 역할을 알아보고 응원의 마음을 나눠요.')
  app.querySelector('#roles-result-count').textContent = unknown ? '' : `${filtered.length}명 소개${isFiltered ? ' 검색됨' : ''}`
  const blanks = isFiltered || unknown ? 0 : Math.max(0, CLASS_CAPACITY - state.profiles.length)
  app.querySelector('#roles-grid').innerHTML = filtered.map(profileCard).join('') + Array.from({ length: blanks }, () => `<article class="role-empty-card"><span aria-hidden="true">✳</span><p>아직 비어 있는 자리</p><small>우리 반 친구의<br>역할 이야기를 기다려요.</small></article>`).join('')
    || `<div class="roles-empty-result">${state.boardLoading ? '역할 소개를 불러오고 있어요.' : state.boardError ? '역할 소개를 불러오지 못했어요.' : '검색 조건에 맞는 친구가 없어요.'}</div>`
  app.querySelector('[data-action="edit-own"]').textContent = isAdminUser(state.user) ? '학생 카드 등록' : ownProfile() ? '내 카드 수정하기' : '내 역할 소개하기'
  const detailWage = app.querySelector('#detail-wages')
  if (detailWage && state.selectedUid) detailWage.innerHTML = wageSummary(state.selectedUid)
  syncStudentChoices()
}

function showNotice(message, isError = false) {
  const target = app.querySelector('#roles-notice')
  if (target) { target.textContent = message; target.classList.toggle('is-error', isError) }
}

function openDetail(profile) {
  state.selectedUid = profile.uid
  const dialog = app.querySelector('#role-detail')
  dialog.innerHTML = `<div class="role-dialog-toolbar"><span>우리 반 역할 설명서</span><button type="button" class="role-close" data-close="role-detail" autofocus>닫기</button></div><div class="role-detail-person"><div>${characterSVG(profile.character)}</div><div><p class="eyebrow">${profile.roles.length === 2 ? '두 가지 책임을 함께 나눠요' : '나의 작은 책임을 소개해요'}</p><h2 id="role-detail-title">${safe(profile.displayName)}의 1인 1역</h2><div class="role-detail-tags">${profile.roles.map(role => `<span>${safe(role.name)} <small>${ROLE_FIELDS[role.field]}</small></span>`).join('')}</div></div></div>
    <section class="role-reading"><p class="eyebrow">DEAR MY JUNIORS</p><h3>5학년 후배에게 전하는<br>나의 1인 1역 설명서</h3><p>${safe(profile.guide || '아직 설명서를 작성하지 않았어요.')}</p></section>
    <section class="role-reading connection-reading"><p class="eyebrow">LEARNING CONNECTION</p><h3>6학년 2학기 5단원(원과 원주율)·인플레이션 연결 메모</h3><p>${safe(profile.connectionMemo || '아직 연결 메모를 작성하지 않았어요.')}</p></section><section id="detail-wages">${wageSummary(profile.uid)}</section>
    <div class="role-dialog-actions"><a class="button button-secondary" href="/student.html?view=wage">주급기입장 열기</a>${canEdit(profile) ? `<button type="button" class="button button-primary" data-edit="${safe(profile.uid)}">카드 수정하기</button>` : ''}</div>`
  if (!dialog.open) dialog.showModal()
}

function characterControls(character) {
  return Object.entries(CHARACTER_OPTIONS).map(([key, options]) => `<label><span>${{ hair: '헤어', expression: '표정', accessory: '소품' }[key]}</span><select name="${key}" data-character>${Object.entries(options).map(([value, text]) => `<option value="${value}" ${character[key] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`).join('')
    + `<label class="character-color"><span>배경색</span><input type="color" name="background" value="${character.background}" data-character></label>`
}

function roleFields(index, role) {
  return `<label><span>${index === 1 ? '첫 번째' : '두 번째'} 역할 이름</span><input name="role${index}Name" maxlength="40" value="${safe(role?.name || '')}" placeholder="예: 우리 반 물가 지킴이" required></label><label><span>역할 분야</span><select name="role${index}Field" required>${Object.entries(ROLE_FIELDS).map(([value, label]) => `<option value="${value}" ${role?.field === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
}

function openEditor(profile = null) {
  if (!isAdminUser(state.user)) profile = ownProfile() || null
  if (!profile && state.profiles.length >= CLASS_CAPACITY) { showNotice('25명 정원이 모두 등록되어 있어요. 기존 카드를 수정해 주세요.', true); return }
  app.querySelector('#role-detail').close()
  state.editingUid = profile?.uid || null
  const character = profile?.character || DEFAULT_CHARACTER
  const dialog = app.querySelector('#role-editor')
  dialog.innerHTML = `<div class="role-dialog-toolbar"><span>나만의 역할 카드</span><button type="button" class="role-close" data-close="role-editor">닫기</button></div><h2 id="role-editor-title">${profile ? '역할 소개 다듬기' : '우리 반에 나를 소개해요'}</h2><p class="role-editor-intro">역할은 기본 1개, 최대 2개까지 등록할 수 있어요.</p>
    <form id="role-form"><fieldset id="role-editor-fields" class="role-form-fields">
      ${isAdminUser(state.user) && !profile ? '<label class="role-account-field"><span>소개할 학생 선택</span><select id="role-student-select" name="studentAccount" required autofocus aria-describedby="role-student-help"></select><small id="role-student-help"></small></label>' : `<p class="role-account-note">${profile && isAdminUser(state.user) ? `${safe(profile.displayName)} 학생의 계정에 연결해서 저장해요.` : '현재 로그인한 내 계정에 자동으로 연결해서 저장해요.'}</p>`}
      <div class="role-editor-top"><section class="role-main-fields"><label><span>학생 이름</span><input name="displayName" maxlength="40" value="${safe(profile?.displayName || (!isAdminUser(state.user) ? state.user.displayName || '' : ''))}" placeholder="친구들이 부르는 나의 이름" required ${!isAdminUser(state.user) ? 'autofocus' : ''}></label><div class="role-field-pair">${roleFields(1, profile?.roles[0])}</div><button type="button" class="role-second-toggle" data-action="toggle-second" aria-expanded="${profile?.roles.length === 2}">${profile?.roles.length === 2 ? '두 번째 역할 빼기' : '두 번째 역할 추가하기'}</button><fieldset id="second-role-fields" class="role-field-pair" ${profile?.roles.length === 2 ? '' : 'hidden disabled'}><legend class="sr-only">두 번째 역할</legend>${roleFields(2, profile?.roles[1])}</fieldset></section>
      <section class="character-editor"><h3>나의 캐릭터 꾸미기</h3><div id="character-preview">${characterSVG(character)}</div><div class="character-controls">${characterControls(character)}</div></section></div>
      <label class="role-writing-field"><span>5학년 후배에게 전하는 나의 1인 1역 설명서</span><small>하는 일, 나만의 요령, 후배에게 전하고 싶은 말을 적어봐요.</small><textarea name="guide" maxlength="3000" rows="6" placeholder="나는 어떤 역할을 맡고 있나요? 어떻게 하면 이 역할을 잘할 수 있을까요?">${safe(profile?.guide || '')}</textarea></label>
      <label class="role-writing-field"><span>6학년 2학기 5단원(원과 원주율)·인플레이션 연결 메모</span><small>원의 둘레를 비교하거나, 물가가 오를 때 재료비와 예산이 어떻게 달라지는지 떠올려봐요.</small><textarea name="connectionMemo" maxlength="2000" rows="4" placeholder="내 역할은 수학, 물가와 어떻게 연결될까요?">${safe(profile?.connectionMemo || '')}</textarea></label>
    </fieldset><p id="role-save-status" class="roles-notice" role="status" aria-live="polite"></p><div class="role-dialog-actions">${profile ? '<button type="button" class="role-remove" data-action="remove-profile">소개 카드 비우기</button>' : ''}<button type="submit" class="button button-primary" id="role-submit">역할 소개 저장하기</button></div></form>`
  const removeButton = dialog.querySelector('[data-action="remove-profile"]')
  if (removeButton) {
    const confirmation = document.createElement('div')
    confirmation.className = 'role-remove-confirm'
    confirmation.hidden = true
    confirmation.innerHTML = '<p>역할 소개 카드를 비울까요? 기존 주급 기록은 그대로 보관됩니다.</p><button type="button" class="tool-button" data-action="cancel-remove-profile">취소</button><button type="button" class="role-remove" data-action="confirm-remove-profile">카드 비우기</button>'
    removeButton.after(confirmation)
  }
  syncStudentChoices()
  dialog.showModal()
}

function syncStudentChoices() {
  const select = app.querySelector('#role-student-select')
  if (!select || !isAdminUser(state.user) || state.saving) return
  const selected = select.value
  const choices = roleStudentChoices(state.user, state.profiles, state.wages)
  select.innerHTML = '<option value="">학생을 선택해 주세요</option>' + choices.map(person => `<option value="${safe(person.uid)}">${safe(person.displayName)}${person.email ? ` · ${safe(person.email)}` : ''}${person.isSelf ? ' (내 계정)' : ''}</option>`).join('')
  select.value = choices.some(person => person.uid === selected) ? selected : ''
  app.querySelector('#role-student-help').textContent = state.wagesLoading
    ? '학생 목록을 불러오고 있어요. 선택한 학생의 계정에 자동으로 연결돼요.'
    : choices.length
      ? '기존 주급 기록에서 학생을 이름으로 선택해요. 목록에 없는 학생은 본인 계정으로 로그인해 소개를 등록할 수 있어요.'
      : '새로 등록할 학생이 없어요. 학생이 본인 계정으로 로그인해 소개를 등록하거나 기존 카드를 수정해 주세요.'
}

function formCharacter(form) {
  return Object.fromEntries(['hair', 'expression', 'accessory', 'background'].map(key => [key, form.elements.namedItem(key).value]))
}

function setSaving(value) {
  state.saving = value
  const dialog = app.querySelector('#role-editor')
  dialog.setAttribute('aria-busy', String(value))
  app.querySelector('#role-editor-fields').disabled = value
  dialog.querySelectorAll('button').forEach(button => { button.disabled = value })
  app.querySelector('#role-submit').innerHTML = value ? '<span class="saving-spinner" aria-hidden="true"></span> 저장 중…' : '역할 소개 저장하기'
}

async function saveEditor(form) {
  const data = new FormData(form)
  // Existing cards stay bound to their account; students always use their login.
  const selectedStudent = isAdminUser(state.user) && !state.editingUid
    ? roleStudentChoices(state.user, state.profiles, state.wages).find(person => person.uid === data.get('studentAccount'))
    : null
  const uid = isAdminUser(state.user) ? state.editingUid || selectedStudent?.uid : state.user.uid
  const status = app.querySelector('#role-save-status')
  status.classList.remove('is-error')
  if (!uid) { status.textContent = '소개를 저장할 학생을 이름으로 선택해 주세요.'; status.classList.add('is-error'); return }
  if (!state.editingUid && state.profiles.some(profile => profile.uid === uid)) { status.textContent = '이미 등록된 학생이에요. 해당 카드의 수정 버튼을 이용해 주세요.'; return }
  const roles = [{ name: data.get('role1Name'), field: data.get('role1Field') }]
  if (!app.querySelector('#second-role-fields').disabled) roles.push({ name: data.get('role2Name'), field: data.get('role2Field') })
  const input = { displayName: data.get('displayName'), roles, character: formCharacter(form), guide: data.get('guide'), connectionMemo: data.get('connectionMemo') }
  const session = state.session
  setSaving(true)
  status.textContent = '우리 반 역할 소개를 저장하고 있어요…'
  try {
    const profile = await saveRoleProfile(state.user, uid, input)
    if (session !== state.session) return
    state.profiles = [...state.profiles.filter(item => item.uid !== uid), profile]
    state.boardError = ''
    app.querySelector('#role-editor').close()
    showNotice('역할 소개를 저장했어요. 친구들과 후배에게 나의 역할을 소개해 보세요.')
    refreshBoard()
  } catch (error) {
    if (session === state.session) { status.textContent = rolesErrorMessage(error); status.classList.add('is-error') }
  } finally { if (session === state.session) setSaving(false) }
}

function startListeners() {
  stopBoard(); stopWages()
  const session = state.session
  const valid = () => session === state.session
  const boardError = error => { if (valid()) { state.boardLoading = false; state.boardError = rolesErrorMessage(error); refreshBoard() } }
  const wageError = error => { if (valid()) { state.wagesLoading = false; state.wages = []; state.wagesError = rolesErrorMessage(error); refreshBoard() } }
  try {
    stopBoard = watchRoleBoard(state.user, (profiles, fromCache) => {
      if (!valid()) return
      state.profiles = profiles; state.boardLoading = false; state.boardError = ''; state.fromCache = fromCache; refreshBoard()
    }, boardError)
  } catch (error) { boardError(error) }
  try {
    stopWages = watchRoleWages(state.user, (records, fromCache) => {
      if (!valid()) return
      state.wages = records; state.wagesLoading = false; state.wagesError = ''; state.wageCache = fromCache; refreshBoard()
    }, wageError)
  } catch (error) { wageError(error) }
}

app.addEventListener('submit', event => {
  event.preventDefault()
  if (event.target.id === 'role-form' && state.user && !state.saving) saveEditor(event.target)
})
app.addEventListener('input', event => {
  if (event.target.id === 'role-student-select') {
    const person = roleStudentChoices(state.user, state.profiles, state.wages).find(person => person.uid === event.target.value)
    if (person) app.querySelector('#role-form').elements.namedItem('displayName').value = person.displayName
  }
  if (event.target.closest('#roles-filters')) {
    const data = new FormData(app.querySelector('#roles-filters'))
    state.filters.count = data.get('count'); state.filters.search = data.get('search'); refreshBoard()
  }
  if (event.target.hasAttribute('data-character')) app.querySelector('#character-preview').innerHTML = characterSVG(formCharacter(app.querySelector('#role-form')))
})
app.addEventListener('click', async event => {
  if (state.saving && event.target.closest('a,button')) { event.preventDefault(); return }
  if (!state.user) return
  const button = event.target.closest('button')
  if (!button) return
  if (button.dataset.close) { app.querySelector(`#${button.dataset.close}`).close(); return }
  if (button.hasAttribute('data-field')) {
    state.filters.field = button.dataset.field
    app.querySelectorAll('[data-field]').forEach(item => item.setAttribute('aria-pressed', String(item === button)))
    refreshBoard()
  }
  if (button.dataset.open) { const profile = state.profiles.find(item => item.uid === button.dataset.open); if (profile) openDetail(profile) }
  if (button.dataset.edit) { const profile = state.profiles.find(item => item.uid === button.dataset.edit); if (profile && canEdit(profile)) openEditor(profile) }
  const action = button.dataset.action
  if (action === 'edit-own') openEditor(isAdminUser(state.user) ? null : ownProfile())
  if (action === 'reset-filters') {
    app.querySelector('#roles-filters').reset(); state.filters = { field: '', count: '', search: '' }
    app.querySelectorAll('[data-field]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.field === ''))); refreshBoard()
  }
  if (action === 'toggle-second') {
    const fields = app.querySelector('#second-role-fields')
    fields.hidden = !fields.hidden; fields.disabled = fields.hidden
    button.setAttribute('aria-expanded', String(!fields.hidden)); button.textContent = fields.hidden ? '두 번째 역할 추가하기' : '두 번째 역할 빼기'
  }
  if (action === 'remove-profile' && state.editingUid) {
    const confirmation = app.querySelector('.role-remove-confirm')
    if (confirmation) confirmation.hidden = false
    button.hidden = true
    return
  }
  if (action === 'cancel-remove-profile') {
    const confirmation = app.querySelector('.role-remove-confirm')
    if (confirmation) confirmation.hidden = true
    const removeButton = app.querySelector('[data-action="remove-profile"]')
    if (removeButton) removeButton.hidden = false
    return
  }
  if (action === 'confirm-remove-profile' && state.editingUid) {
    const session = state.session
    const uid = state.editingUid
    setSaving(true)
    try {
      await removeRoleProfile(state.user, uid)
      if (session !== state.session) return
      state.profiles = state.profiles.filter(item => item.uid !== uid); app.querySelector('#role-editor').close(); showNotice('소개 카드를 비웠어요. 새로운 역할을 등록할 수 있어요.'); refreshBoard()
    } catch (error) {
      if (session === state.session) { const status = app.querySelector('#role-save-status'); status.textContent = rolesErrorMessage(error); status.classList.add('is-error') }
    } finally { if (session === state.session) setSaving(false) }
  }
})
window.addEventListener('beforeunload', event => { if (state.saving) { event.preventDefault(); event.returnValue = '' } })

if (auth) {
  onAuthStateChanged(auth, user => {
    if (state.ready && state.user?.uid === user?.uid) { state.user = user; return }
    stopBoard(); stopWages(); state.session += 1
    Object.assign(state, { user, ready: true, profiles: [], wages: [], boardLoading: true, wagesLoading: true, boardError: '', wagesError: '', fromCache: false, wageCache: false, filters: { field: '', count: '', search: '' }, selectedUid: null, editingUid: null, saving: false })
    if (!user) { renderLogin(); return }
    renderDashboard(); startListeners()
  }, () => {
    stopBoard(); stopWages(); state.session += 1
    state.user = null; state.profiles = []; state.wages = []; state.saving = false
    renderLogin('로그인 정보를 확인하지 못했어요. 처음 화면에서 다시 로그인해 주세요.')
  })
} else renderLogin('Firebase 설정을 확인한 뒤 처음 화면에서 로그인해 주세요.')
