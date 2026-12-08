import './styles.css'
import './mypage.css'
import './studentNumber.css'
import './badges.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { CLASS_ATTENDANCE_NUMBERS, firebaseErrorMessage, getMyStudentNumber, saveStudentNumber, watchMyActivities, watchMyBadge } from './studentRepository.js'
import { renderBadge, studentBadgeIds } from './badges.js'

const app = document.querySelector('#mypage-app')
let stopActivities = () => {}
let stopBadge = () => {}
let currentUser = null
let currentRecords = []
let currentBadge = null
let currentError = ''
let currentStudentNumber = null
let numberLoading = true
let numberSaving = false
let numberMessage = ''
let numberError = false
const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const dateOf = record => record.activityDate && /^\d{4}-\d{2}-\d{2}$/.test(record.activityDate)
  ? new Date(`${record.activityDate}T12:00:00`)
  : record.createdAt?.toDate?.() || new Date(record.clientCreatedAt || '')
const dateLabel = record => {
  const date = dateOf(record)
  return Number.isNaN(date.getTime()) ? '날짜 미상' : new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(date)
}

function numberErrorText(error) {
  if (error?.code === 'app/invalid-student-number') return '1~14번 또는 51~61번 중에서 골라 주세요.'
  if (error?.code === 'app/student-number-already-set') return '출석번호는 한 번 등록하면 바꿀 수 없어요. 수정이 필요하면 선생님께 말씀해 주세요.'
  if (error?.code === 'app/student-number-in-use') return '이미 등록된 번호예요. 내 출석번호를 다시 확인해 주세요.'
  if (error?.code === 'permission-denied') return '저장 권한을 확인할 수 없어요. 선생님께 도움을 요청해 주세요.'
  return '출석번호를 저장하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.'
}

function render() {
  if (!currentUser) return
  const poems = currentRecords.filter(record => record.category === 'poem')
  const archive = currentRecords.length ? currentRecords.map(record => {
    const fields = record.fields || {}
    const isScrap = record.mode === 'scrap' || record.type === 'existing'
    const title = fields.title || record.title || (record.category === 'poem' ? '나의 시' : record.categoryLabel || '활동 기록')
    const body = fields.body || fields.learning || fields.promise || ''
    const notes = isScrap ? [
      ['시인', fields.author],
      ['출처', fields.source || [fields.sourceTitle, fields.sourcePage].filter(Boolean).join(' · ')],
      ['마음에 남은 구절', fields.favoriteQuote],
      ['고른 이유와 나의 생각', fields.reflection],
    ].filter(([, value]) => value).map(([label, value]) => `<p class="archive-note"><strong>${safe(label)}</strong> ${safe(value)}</p>`).join('') : ''
    return `<article class="archive-card"><time datetime="${safe(record.activityDate || '')}">${record.activityDate ? '활동일 · ' : ''}${safe(dateLabel(record))}</time><span class="category-pill category-${safe(record.category || 'other')}">${safe(isScrap ? '기존 시 스크랩' : record.categoryLabel || record.category || '활동')}</span><h3>${safe(title)}</h3>${notes}${body ? `<p class="archive-body">${safe(body)}</p>` : ''}${record.drawing?.downloadURL ? `<img class="archive-image" src="${safe(record.drawing.downloadURL)}" alt="${safe(title)} 시화 이미지" loading="lazy">` : ''}<details><summary>비계 대화 ${Array.isArray(record.conversation) ? record.conversation.length : 0}개 보기</summary><div class="record-conversation">${(record.conversation || []).map(message => `<div class="message ${message.role === 'assistant' ? 'bot-message' : 'user-message'}"><span class="message-name">${message.role === 'assistant' ? '도우미' : '나'}</span><p>${safe(message.text)}</p></div>`).join('') || '<p class="small-note">저장된 대화가 없어요.</p>'}</div></details></article>`
  }).join('') : '<div class="empty-state"><span>✿</span><p>아직 저장한 활동이 없어요.<br>첫 기록을 남겨 볼까요?</p><a class="button button-primary" href="/student.html?category=poem">시 쓰기 시작하기</a></div>'
  const numberOptions = CLASS_ATTENDANCE_NUMBERS.map(number => `<option value="${number}" ${number === currentStudentNumber ? 'selected' : ''}>${number}번</option>`).join('')
  const numberStatus = numberLoading ? '출석번호를 확인하고 있어요.'
    : numberMessage || (currentStudentNumber ? '출석번호가 등록되어 있어요. 변경이 필요하면 선생님께 말씀해 주세요.' : '우리 반 게시판에 표시할 내 출석번호를 등록해 주세요.')
  app.innerHTML = `<header class="topbar"><a class="brand" href="/">인성보감</a><nav class="student-nav"><a href="/">처음 화면</a><a href="/student.html">활동 시작</a></nav></header><main class="mypage-main"><section class="mypage-profile"><div class="profile-avatar">${safe((currentUser.displayName || currentUser.email || '학').slice(0, 1))}</div><div><p class="eyebrow">MY PAGE</p><h1>${safe(currentUser.displayName || '학생')}님의 기록</h1><p>${safe(currentUser.email || '')}</p><div class="badge-shelf" aria-label="보유 뱃지">${studentBadgeIds(currentBadge).map(id => renderBadge(id)).join('')}</div><form id="student-number-form" class="student-number-form"><label for="student-number">내 출석번호</label><div class="student-number-controls"><select id="student-number" name="studentNumber" required ${currentStudentNumber || numberLoading || numberSaving ? 'disabled' : ''}><option value="">번호 선택</option>${numberOptions}</select><button class="button button-secondary" type="submit" ${currentStudentNumber || numberLoading || numberSaving ? 'disabled' : ''}>${numberSaving ? '저장 중…' : '저장'}</button></div><p class="save-status ${numberError ? 'is-error' : ''}" role="status" aria-live="polite">${safe(numberStatus)}</p></form></div></section><section class="mypage-stats"><article><strong>${poems.length}</strong><span>작성한 시</span></article><article><strong>${currentRecords.length}</strong><span>전체 활동</span></article><article><strong>${currentRecords.filter(record => record.drawing).length}</strong><span>시화와 그림</span></article></section><section class="mypage-archive"><div class="list-heading"><div><p class="eyebrow">MY ARCHIVE</p><h2>나의 시와 활동</h2></div></div><p class="save-status ${currentError ? 'is-error' : ''}" role="status">${safe(currentError)}</p>${archive}</section></main><footer><span>인성보감</span><span>나의 발자국을 차근차근</span></footer>`
  const note = document.createElement('small')
  note.className = 'teacher-entry-note'
  const link = document.createElement('a')
  link.href = '/badgeBoard.html'
  link.className = 'teacher-entry-link'
  link.textContent = '우리 반 뱃지 게시판'
  note.append(link)
  app.querySelector('footer').append(note)
}

app.addEventListener('submit', async event => {
  if (event.target.id !== 'student-number-form') return
  event.preventDefault()
  if (!currentUser || numberSaving) return
  const selected = Number(new FormData(event.target).get('studentNumber'))
  numberSaving = true
  numberMessage = ''
  numberError = false
  render()
  try {
    currentStudentNumber = await saveStudentNumber(currentUser, selected)
    numberMessage = `${currentStudentNumber}번으로 저장했어요.`
  } catch (error) {
    numberMessage = numberErrorText(error) || firebaseErrorMessage(error)
    numberError = true
  } finally {
    numberSaving = false
    render()
  }
})

if (!auth) {
  app.innerHTML = '<main class="mypage-main"><section class="key-card"><h1>Firebase 설정을 확인해 주세요.</h1><a class="button button-primary" href="/">처음 화면</a></section></main>'
} else onAuthStateChanged(auth, user => {
  stopActivities(); stopBadge()
  if (!user) { window.location.replace('/'); return }
  currentUser = user
  currentRecords = []
  currentBadge = null
  currentError = ''
  currentStudentNumber = null
  numberLoading = true
  numberSaving = false
  numberMessage = ''
  numberError = false
  render()
  stopActivities = watchMyActivities(user, records => { currentRecords = records; render() }, error => { currentError = firebaseErrorMessage(error); render() })
  stopBadge = watchMyBadge(user, badge => { currentBadge = badge; render() }, error => { numberMessage = numberErrorText(error); numberError = true; render() })
  getMyStudentNumber(user).then(number => {
    currentStudentNumber = number
    numberLoading = false
    render()
  }).catch(() => {
    numberLoading = false
    numberMessage = '출석번호를 불러오지 못했어요.'
    numberError = true
    render()
  })
})
