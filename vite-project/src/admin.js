import './styles.css'
import './mypage.css'
import './badges.css'
import './review.css'
import './poemRankings.css'
import './writerQuiz.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isAdminUser, isDemoUser } from './firebaseConfig.js'
import { studentCode, studentLabel } from './accountIdentity.js'
import { categoryNames, deleteTeacherRecord, filterTeacherRecords, markTeacherActivityReviewed, publishExistingPassedPoems, sanitizeClassRoster, setStudentBadge, setTeacherActivityPass, teacherErrorMessage, watchTeacherBadges, watchTeacherRecords, watchTeacherStudents } from './teacherRepository.js'
import { BADGE_CATALOG, renderBadge, studentBadgeIds } from './badges.js'
import { WRITER_RESULTS } from './writerType.js'
import { poemHelperName } from './poemBrainstorm.js'
import { mountClassFeaturePanel } from './classFeaturePanel.js'
import { sanitizeLegacyRoleBoard } from './rolesRepository.js'
import { watchClassPoemRankings } from './poemRankRepository.js'
import { isOriginalPoem, poemRankBadges, rankingForPoem } from './poemRankings.js'
import { activityDrawingUrl } from './activityDrawing.js'

const app = document.querySelector('#teacher-app')
const state = {
  user: null, records: [], badges: [], students: [], loading: true, fromCache: false, errors: {},
  poemRanks: new Map(), ranksLoading: false, ranksError: '',
  filters: { from: '', to: '', category: '', student: '' },
  visibleCount: 12, selectedKey: null, pendingDelete: null, deleting: false, session: 0,
}
let unsubscribe = () => {}
let unsubscribeBadges = () => {}
let unsubscribeStudents = () => {}
let unsubscribeClassFeatures = () => {}
let unsubscribePoemRanks = () => {}
let anthologyBackfillSession = -1
const safe = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const collectionLabels = { studentActivities: '학생 활동', wageEntries: '주급기입장' }
const recordLabel = record => record.isDemo === true ? `${record.categoryLabel} · sn 체험` : record.categoryLabel
const hasAdminSession = () => isAdminUser(auth?.currentUser) && auth.currentUser.uid === state.user?.uid
const fieldLabels = { learning: '오늘의 배움', promise: '마음 다짐', title: '제목', body: '본문', subject: '과목', unit: '단원명', author: '시인 (지은이)', sourceTitle: '시집 / 책 제목', sourcePage: '쪽수', source: '출처', favoriteQuote: '마음에 남은 구절', reflection: '고른 이유 · 느낀 점' }

function rankBadges(record) {
  return isOriginalPoem(record) ? poemRankBadges(rankingForPoem(state.poemRanks.get(record.uid), record.id)) : ''
}

function denyAccess(message = '접근 권한이 없습니다. 관리자 계정으로 로그인해 주세요.') {
  unsubscribe()
  unsubscribeBadges()
  unsubscribeStudents()
  unsubscribeClassFeatures()
  unsubscribePoemRanks()
  state.session += 1
  state.user = null
  state.records = []
  state.badges = []
  state.students = []
  state.poemRanks = new Map()
  state.selectedKey = null
  state.pendingDelete = null
  state.deleting = false
  app.replaceChildren()
  console.info('Teacher dashboard access denied:', message)
  window.location.replace('/index.html')
}

function renderDashboard() {
  const template = document.querySelector('#teacher-dashboard')
  app.replaceChildren(template.content.cloneNode(true))
  const badgeSection = document.createElement('section')
  badgeSection.className = 'badge-admin'
  badgeSection.innerHTML = '<h2>학생 뱃지 관리</h2><div id="badge-admin-list" class="badge-admin-list"></div>'
  app.querySelector('#monitor-records').before(badgeSection)
  app.querySelector('.teacher-account').textContent = '선생님'
  app.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('cancel', event => {
    if (state.deleting) event.preventDefault()
  }))
  app.querySelector('#record-dialog').addEventListener('close', () => { state.selectedKey = null })
  app.querySelector('#delete-dialog').addEventListener('close', () => { state.pendingDelete = null; setDeleteBusy(false) })
  app.querySelector('#image-dialog').addEventListener('close', () => {
    app.querySelector('#large-drawing').removeAttribute('src')
    app.querySelector('#image-dialog .image-error').textContent = ''
  })
  renderRecords()
}

function recordTitle(record) {
  if (record.category === 'wage') return record.activity || '주급 기록'
  return record.fields.title || record.title || record.fields.subject || record.categoryLabel
}

function ownerLabel(record) {
  const studentNumber = state.students.find(student => student.uid === record.uid)?.studentNumber
  return studentLabel({ uid: record.uid, isDemo: record.isDemo, studentNumber: studentNumber ?? record.studentNumber })
}

function recordPreview(record) {
  if (record.category === 'wage') return record.reflection || `${record.week || ''}주차 활동 기록`
  return record.fields.learning || record.fields.body || record.fields.promise || record.fields.unit || '기록을 열어 내용을 살펴보세요.'
}

function reviewFlagMarkup(record) {
  if (!record.needsReview) return ''
  return `<span class="review-flag">확인 필요</span><span class="review-reason">${safe(record.reviewReason || '표현을 한 번 확인해 주세요.')}</span>`
}

function reviewActionMarkup(record) {
  return record.needsReview ? `<button type="button" class="review-complete-button" data-review="${safe(record.key)}">확인 완료</button>` : ''
}

function recordCard(record) {
  const key = safe(record.key)
  const label = safe(ownerLabel(record))
  const drawing = state.filters.category === 'anthology' ? activityDrawingUrl(record.drawing) : ''
  return `<article class="monitor-card"><button type="button" class="record-open" data-open="${key}" aria-label="${label}의 ${safe(record.categoryLabel)} 기록 열기">
    <span class="record-card-top"><span class="category-pill category-${Object.hasOwn(categoryNames, record.category) ? record.category : 'other'}">${safe(recordLabel(record))}</span><span class="record-date">${record.activityDate ? '활동일 · ' : ''}${safe(record.dateKey || '날짜 없음')}</span></span>
    <span class="record-owner"><span class="student-initial" aria-hidden="true">${record.isDemo ? 'sn' : '학'}</span><span><strong>${label}</strong></span></span>
    ${reviewFlagMarkup(record)}<span class="record-title">${safe(recordTitle(record))}</span>${rankBadges(record)}<span class="record-preview">${safe(recordPreview(record))}</span>
    ${drawing ? `<img class="monitor-poem-artwork" src="${safe(drawing)}" alt="${safe(recordTitle(record))} 시화" loading="lazy">` : ''}
    <span class="record-indicators">${record.category === 'wage' ? `${safe(record.amount ?? 0)} ${record.unit === 'points' ? '포인트' : '원'}` : `${record.conversation.length}개 대화${record.drawing ? ' · 그림 포함' : ''}`}</span>
    </button><div class="record-card-actions">${reviewActionMarkup(record)}${record.category === 'poem' ? `<button type="button" class="tool-button" data-pass="${key}" aria-pressed="${record.pass === true}">${record.pass === true ? 'PASS 해제' : 'PASS'}</button>` : ''}<button type="button" class="link-button" data-open="${key}">기록 펼쳐보기 →</button><button type="button" class="delete-link" data-delete="${key}">삭제</button></div></article>`
}

function renderRecords() {
  if (!hasAdminSession()) return
  const list = app.querySelector('#monitor-records')
  if (!list) return
  const activities = state.records.filter(record => record.category !== 'wage')
  const badgePanel = app.querySelector('#badge-admin-list')
  if (badgePanel) {
    const studentsByUid = new Map(state.students.map(student => [student.uid, student]))
    state.records.filter(record => record.uid && !record.isDemo && !isDemoUser({ uid: record.uid })).forEach(record => {
      if (!studentsByUid.has(record.uid)) studentsByUid.set(record.uid, record)
    })
    const students = [...studentsByUid.values()].sort((a, b) => ownerLabel(a).localeCompare(ownerLabel(b), 'ko', { numeric: true }))
    badgePanel.innerHTML = students.length ? students.map(student => {
      const badge = state.badges.find(item => item.uid === student.uid)
      const ids = studentBadgeIds(badge)
      const shelf = ids.map(id => renderBadge(id, { compact: true })).join('')
      const writerType = WRITER_RESULTS[student.writerType]?.teacher || '미진단'
      const controls = BADGE_CATALOG.filter(definition => !definition.isDefault).map(definition => {
        const hasBadge = ids.includes(definition.id)
        return `<button class="tool-button" type="button" title="${safe(definition.desc)}" aria-pressed="${hasBadge}" data-badge-uid="${safe(student.uid)}" data-badge-id="${safe(definition.id)}" data-badge-enabled="${hasBadge ? 'true' : 'false'}">${hasBadge ? `${safe(definition.name)} 회수` : `${safe(definition.name)} 부여`}</button>`
      }).join('')
      return `<article class="badge-admin-row"><span class="badge-student-details"><strong>${safe(ownerLabel(student))}</strong><small>${safe(studentCode(student.uid))}</small><span class="writer-type-teacher-tag">${safe(writerType)}</span><span class="badge-shelf">${shelf}</span></span><span class="badge-admin-controls">${controls}</span></article>`
    }).join('') : '<p class="small-note">활동을 기록한 학생이 표시됩니다.</p>'
  }
  app.querySelector('#stat-total').textContent = state.records.length
  app.querySelector('#stat-students').textContent = new Set(state.records.map(record => record.uid).filter(Boolean)).size
  app.querySelector('#stat-activities').textContent = activities.length
  app.querySelector('#stat-wages').textContent = state.records.length - activities.length
  const invalidRange = state.filters.from && state.filters.to && state.filters.from > state.filters.to
  const studentNumbers = new Map(state.students.map(student => [student.uid, student.studentNumber]))
  const filtered = invalidRange ? [] : filterTeacherRecords(state.records, { ...state.filters, studentNumbers, rankings: state.poemRanks })
  app.querySelector('#result-count').textContent = `${filtered.length}건 / 전체 ${state.records.length}건`
  const errors = Object.entries(state.errors).map(([name, error]) => `${collectionLabels[name]}: ${error}`)
  const anthology = state.filters.category === 'anthology'
  if (anthology && state.ranksError) errors.push(`문집 후보 · ${state.ranksError}`)
  const loading = state.loading || (anthology && state.ranksLoading)
  const status = app.querySelector('#monitor-status')
  status.classList.toggle('is-error', Boolean(invalidRange || errors.length))
  status.innerHTML = `${safe(invalidRange ? '시작 날짜가 마지막 날짜보다 늦습니다. 날짜 범위를 확인해 주세요.' : errors.join(' ')
    || (loading ? '학생 기록을 불러오고 있습니다…' : state.fromCache ? '서버에 연결 중입니다. 마지막으로 확인한 기록을 표시합니다.' : '저장된 기록을 실시간으로 확인하고 있습니다.'))}${errors.length ? ' <button type="button" class="link-button" data-action="retry-records">다시 불러오기</button>' : ''}`
  list.innerHTML = filtered.length ? filtered.slice(0, state.visibleCount).map(recordCard).join('')
    : `<div class="monitor-empty"><span aria-hidden="true">✿</span><p>${loading ? '기록을 차곡차곡 모으고 있어요.' : errors.length ? '기록을 불러오지 못했습니다. 위 안내를 확인해 주세요.' : '조건에 맞는 기록이 없습니다.'}</p></div>`
  app.querySelector('[data-action="load-more"]').hidden = filtered.length <= state.visibleCount
  const selected = app.querySelector('#record-dialog')
  if (selected.open && !state.records.some(record => record.key === state.selectedKey)) {
    app.querySelector('#image-dialog').close()
    selected.close()
  }
}

function detailFields(record) {
  const fields = record.category === 'wage'
    ? [['활동 날짜', record.date], ['주차', `${record.week}주차`], ['활동 / 역할 내용', record.activity], ['주급 금액 / 포인트', `${record.amount} ${record.unit === 'points' ? '포인트' : '원'}`], ['한 줄 소감', record.reflection || '작성한 소감이 없습니다.']]
    : Object.entries(record.fields).map(([name, value]) => [name === 'body' ? ((record.mode === 'scrap' || record.type === 'existing') ? '스크랩한 시 본문' : ({ diary: '일기', poem: '시', review: '배운 내용·어휘' }[record.category] || '본문')) : fieldLabels[name] || name, value])
  return fields.map(([label, value]) => `<section class="detail-field"><h3>${safe(label)}</h3><p>${safe(value)}</p></section>`).join('') || '<p class="small-note">작성한 글이 없습니다.</p>'
}

function openDetail(record) {
  state.selectedKey = record.key
  const url = activityDrawingUrl(record.drawing)
  const isPoem = record.category === 'poem'
  const conversationTitle = isPoem ? `${poemHelperName}와 나눈 이야기` : '챗봇과 나눈 이야기'
  const assistantName = isPoem ? poemHelperName : '다정한 보감이'
  app.querySelector('#record-detail').innerHTML = `<div class="dialog-toolbar"><span class="category-pill">${safe(recordLabel(record))}</span><button type="button" class="tool-button" data-close="record-dialog" autofocus>닫기 ×</button></div>
    <div class="poem-ranked-title"><h2 id="record-dialog-title">${safe(recordTitle(record))}</h2>${rankBadges(record)}</div><p class="detail-owner">${safe(ownerLabel(record))}<br>${record.activityDate ? '활동일 · ' : ''}${safe(record.dateKey || '날짜 없음')}</p>
    ${record.needsReview ? `<section class="review-detail" aria-label="확인 필요 기록"><div><span class="review-flag">확인 필요</span><p>${safe(record.reviewReason || '표현을 한 번 확인해 주세요.')}</p></div><button type="button" class="review-complete-button" data-review="${safe(record.key)}">확인 완료</button></section>` : ''}
    <div class="detail-fields">${detailFields(record)}</div>
    ${record.category !== 'wage' ? `<section class="detail-section"><h3>${conversationTitle}</h3><div class="record-conversation">${record.conversation.length ? record.conversation.map(message => `<div class="message ${message.role === 'assistant' ? 'bot-message' : 'user-message'}"><span class="message-name">${message.role === 'assistant' ? assistantName : '학생'}</span><p>${safe(message.text)}</p></div>`).join('') : '<p class="small-note">저장된 대화가 없습니다.</p>'}</div></section>` : ''}
    ${url ? `<section class="detail-section"><div class="drawing-heading"><h3>${isPoem ? '시화' : '학생이 그린 그림'}</h3><button type="button" class="link-button" data-action="enlarge-image">크게 보기 ↗</button></div><button type="button" class="detail-image-button" data-action="enlarge-image" aria-label="그림 크게 보기"><img data-record-image src="${safe(url)}" alt="학생이 제출한 그림"></button><p class="image-error small-note" role="status"></p></section>` : record.drawing ? '<p class="small-note">그림 주소를 확인할 수 없습니다.</p>' : ''}
    <div class="detail-footer"><button type="button" class="delete-link" data-delete="${safe(record.key)}">이 기록 삭제</button></div>`
  const dialog = app.querySelector('#record-dialog')
  if (!dialog.open) dialog.showModal()
}

function requestDelete(record) {
  state.pendingDelete = record
  app.querySelector('#delete-description').textContent = `${ownerLabel(record)} · ${recordLabel(record)} · ${recordTitle(record)}`
  app.querySelector('#delete-status').textContent = ''
  app.querySelector('#delete-status').classList.remove('is-error')
  setDeleteBusy(false)
  app.querySelector('#delete-dialog').showModal()
}

function setDeleteBusy(busy) {
  state.deleting = busy
  const dialog = app.querySelector('#delete-dialog')
  if (!dialog) return
  dialog.setAttribute('aria-busy', String(busy))
  dialog.querySelectorAll('button').forEach(button => { button.disabled = busy })
  dialog.querySelector('[data-action="confirm-delete"]').innerHTML = busy ? '<span class="saving-spinner" aria-hidden="true"></span> 삭제 중…' : '삭제하기'
}

function startWatching() {
  unsubscribe()
  unsubscribePoemRanks()
  state.loading = true
  state.ranksLoading = true
  state.ranksError = ''
  state.errors = {}
  renderRecords()
  const session = state.session
  try {
    unsubscribe = watchTeacherRecords(state.user, update => {
      if (session !== state.session) return
      Object.assign(state, update)
      renderRecords()
      if (!update.loading && anthologyBackfillSession !== session) {
        anthologyBackfillSession = session
        publishExistingPassedPoems(state.user, state.records).catch(error => {
          if (session === state.session) app.querySelector('#monitor-notice').textContent = teacherErrorMessage(error)
        })
      }
    })
  } catch (error) {
    state.loading = false
    state.errors = { studentActivities: teacherErrorMessage(error) }
    renderRecords()
  }
  const rankingError = error => {
    if (session !== state.session) return
    state.ranksError = teacherErrorMessage(error)
    state.ranksLoading = false
    renderRecords()
  }
  try {
    unsubscribePoemRanks = watchClassPoemRankings(state.user, ranks => {
      if (session !== state.session) return
      state.poemRanks = ranks
      state.ranksLoading = false
      state.ranksError = ''
      renderRecords()
    }, rankingError)
  } catch (error) { rankingError(error) }
}

app.addEventListener('submit', event => event.preventDefault())
app.addEventListener('input', event => {
  if (!event.target.closest('#monitor-filters') || !hasAdminSession()) return
  state.filters = Object.fromEntries(new FormData(app.querySelector('#monitor-filters')))
  state.visibleCount = 12
  renderRecords()
})
app.addEventListener('error', event => {
  if (event.target.tagName !== 'IMG') return
  const status = event.target.closest('dialog')?.querySelector('.image-error')
  if (status) status.textContent = '그림을 불러오지 못했습니다. 연결 상태를 확인하거나 기록을 다시 열어 주세요.'
}, true)
app.addEventListener('click', async event => {
  if (state.deleting) { if (event.target.closest('a,button')) event.preventDefault(); return }
  if (!state.user) return
  if (!hasAdminSession()) { denyAccess(); return }
  const button = event.target.closest('button')
  if (!button) return
  if (button.dataset.pass) {
    const record = state.records.find(item => item.key === button.dataset.pass)
    if (!record) return
    button.disabled = true
    try {
      await setTeacherActivityPass(state.user, record, record.pass !== true)
      app.querySelector('#monitor-notice').textContent = record.pass === true ? 'PASS를 해제했습니다.' : '작품을 PASS 처리했습니다.'
    } catch (error) {
      app.querySelector('#monitor-notice').textContent = teacherErrorMessage(error)
    } finally { button.disabled = false }
    return
  }
  if (button.dataset.review) {
    const record = state.records.find(item => item.key === button.dataset.review)
    if (!record) return
    const session = state.session
    button.disabled = true
    try {
      await markTeacherActivityReviewed(state.user, record)
      if (session !== state.session) return
      app.querySelector('#monitor-notice').textContent = '확인 완료로 처리했어요.'
      const detail = button.closest('.review-detail')
      if (detail) detail.innerHTML = '<p class="review-done-message" role="status">확인 완료로 처리했어요.</p>'
      else { button.textContent = '확인 완료'; button.classList.add('is-complete') }
    } catch (error) {
      if (session !== state.session) return
      app.querySelector('#monitor-notice').textContent = teacherErrorMessage(error)
      button.disabled = false
    }
    return
  }
  if (button.dataset.badgeUid && button.dataset.badgeId) {
    const session = state.session
    button.disabled = true
    try {
      const enabled = button.dataset.badgeEnabled !== 'true'
      await setStudentBadge(state.user, button.dataset.badgeUid, button.dataset.badgeId, enabled)
      if (session !== state.session) return
      app.querySelector('#monitor-notice').textContent = enabled ? '뱃지를 부여했습니다.' : '뱃지를 회수했습니다.'
    } catch (error) {
      if (session !== state.session) return
      app.querySelector('#monitor-notice').textContent = teacherErrorMessage(error)
    } finally { button.disabled = false }
    return
  }
  if (button.dataset.close) { app.querySelector(`#${button.dataset.close}`).close(); return }
  if (button.dataset.open) {
    const record = state.records.find(record => record.key === button.dataset.open)
    if (record) openDetail(record)
    return
  }
  if (button.dataset.delete) {
    const record = state.records.find(record => record.key === button.dataset.delete)
    if (record) requestDelete(record)
    return
  }
  const action = button.dataset.action
  if (action === 'reset-filters') {
    app.querySelector('#monitor-filters').reset()
    state.filters = { from: '', to: '', category: '', student: '' }
    state.visibleCount = 12
    renderRecords()
  }
  if (action === 'retry-records') startWatching()
  if (action === 'load-more') { state.visibleCount += 12; renderRecords() }
  if (action === 'enlarge-image') {
    const record = state.records.find(record => record.key === state.selectedKey)
    const url = activityDrawingUrl(record?.drawing)
    if (url) { app.querySelector('#large-drawing').src = url; app.querySelector('#image-dialog').showModal() }
  }
  if (action === 'confirm-delete' && state.pendingDelete) {
    const record = state.pendingDelete
    const session = state.session
    setDeleteBusy(true)
    const status = app.querySelector('#delete-status')
    status.classList.remove('is-error')
    status.textContent = '기록과 그림을 삭제하고 있습니다…'
    try {
      await deleteTeacherRecord(state.user, record)
      if (session !== state.session) return
      state.records = state.records.filter(item => item.key !== record.key)
      app.querySelector('#image-dialog').close()
      if (state.selectedKey === record.key) app.querySelector('#record-dialog').close()
      app.querySelector('#delete-dialog').close()
      app.querySelector('#monitor-notice').textContent = '선택한 기록과 연결된 그림을 삭제했습니다.'
      renderRecords()
    } catch (error) {
      if (session === state.session) { status.textContent = teacherErrorMessage(error); status.classList.add('is-error') }
    } finally {
      if (session === state.session) setDeleteBusy(false)
    }
  }
})

window.addEventListener('beforeunload', event => {
  if (state.deleting) { event.preventDefault(); event.returnValue = '' }
})

if (auth) {
  onAuthStateChanged(auth, user => {
    unsubscribe()
    unsubscribeBadges()
    unsubscribeStudents()
    unsubscribeClassFeatures()
    unsubscribePoemRanks()
    state.session += 1
    if (!isAdminUser(user)) {
      denyAccess(isDemoUser(user) ? 'sn 체험 계정은 학생 기능을 이용할 수 있어요. 교사 공간은 등록된 관리자 계정으로 로그인해 주세요.' : undefined)
      return
    }
    state.user = user
    state.records = []
    state.badges = []
    state.students = []
    state.poemRanks = new Map()
    state.filters = { from: '', to: '', category: '', student: '' }
    state.visibleCount = 12
    state.selectedKey = null
    state.pendingDelete = null
    state.deleting = false
    state.loading = true
    state.errors = {}
    state.fromCache = false
    renderDashboard()
    unsubscribeClassFeatures = mountClassFeaturePanel(app.querySelector('.class-feature-panel'), user)
    startWatching()
    const session = state.session
    const showError = error => {
      if (session === state.session) app.querySelector('#monitor-notice').textContent = teacherErrorMessage(error)
    }
    sanitizeClassRoster(user).catch(showError)
    sanitizeLegacyRoleBoard(user).catch(showError)
    unsubscribeBadges = watchTeacherBadges(user, badges => { state.badges = badges; renderRecords() }, showError)
    unsubscribeStudents = watchTeacherStudents(user, students => { state.students = students; renderRecords() }, showError)
  }, () => denyAccess('로그인 정보를 확인하지 못했습니다. 다시 로그인해 주세요.'))
} else {
  denyAccess('Firebase 설정 또는 관리자 UID를 확인해 주세요.')
}
