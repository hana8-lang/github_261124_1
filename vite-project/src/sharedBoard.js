import './styles.css'
import './sharedBoard.css'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { canManageSharedPost, deleteSharedPost, saveSharedPost, sharedBoardErrorMessage, sharedPostLimit, watchSharedPosts } from './sharedBoardRepository.js'

const content = document.querySelector('#shared-board-content')
const access = document.querySelector('#shared-board-access')
const form = document.querySelector('#shared-board-form')
const field = document.querySelector('#shared-board-body')
const save = document.querySelector('#shared-board-save')
const cancel = document.querySelector('#shared-board-cancel')
const status = document.querySelector('#shared-board-status')
const listStatus = document.querySelector('#shared-board-list-status')
const list = document.querySelector('#shared-board-posts')
const dialog = document.querySelector('#shared-board-delete')
const deleteStatus = document.querySelector('#shared-board-delete-status')
const confirmDelete = document.querySelector('#shared-board-confirm')
const state = { user: null, posts: [], revision: 0, draftId: null, editingId: null, deletingId: null, busy: false }
let stop = () => {}
field.maxLength = sharedPostLimit

const safe = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeZone: 'Asia/Seoul' })

function setStatus(target, message, error = false) {
  target.textContent = message
  target.classList.toggle('is-error', error)
}

function setBusy(busy) {
  state.busy = busy
  field.disabled = save.disabled = cancel.disabled = busy
  dialog.querySelectorAll('button').forEach(button => { button.disabled = busy })
}

function editPost(post = null) {
  state.editingId = post?.id ?? null
  state.draftId = null
  field.value = post?.body ?? ''
  document.querySelector('#shared-board-label').textContent = post ? '나눔 글 수정' : '친구들과 나눌 글'
  save.textContent = post ? '수정 저장' : '글 올리기'
  cancel.hidden = !post
}

function renderPosts() {
  list.innerHTML = state.posts.map(post => {
    const label = post.isDemo ? 'sn 체험' : '학생'
    const date = post.createdAt?.toDate?.()
    return `<article class="shared-board-card">
      <div class="shared-board-post-heading"><strong>${label}${post.uid === state.user?.uid ? ' · 내 글' : ''}</strong>
        ${date ? `<time datetime="${date.toISOString()}">${dateFormat.format(date)}</time>` : ''}</div>
      <p class="shared-board-post-body">${safe(post.body)}</p>
      ${canManageSharedPost(state.user, post) ? `<div class="shared-board-actions">
        <button type="button" class="tool-button" data-edit="${safe(post.id)}">수정</button>
        <button type="button" class="tool-button" data-delete="${safe(post.id)}">지우기</button>
      </div>` : ''}
    </article>`
  }).join('')
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (!state.user || state.busy) return
  const { revision, user, editingId } = state
  const id = editingId || (state.draftId ||= crypto.randomUUID())
  setBusy(true)
  setStatus(status, '나눔 글을 저장하고 있어요…')
  try {
    await saveSharedPost(user, id, field.value, { editing: Boolean(editingId) })
    if (revision !== state.revision) return
    editPost()
    setStatus(status, editingId ? '수정한 글을 저장했어요.' : '글을 올렸어요.')
  } catch (error) {
    if (revision === state.revision) setStatus(status, sharedBoardErrorMessage(error), true)
  } finally {
    if (revision === state.revision) setBusy(false)
  }
})

cancel.addEventListener('click', () => editPost())
list.addEventListener('click', event => {
  if (state.busy) return
  const button = event.target.closest('[data-edit], [data-delete]')
  if (!button) return
  const post = state.posts.find(item => item.id === (button.dataset.edit || button.dataset.delete))
  if (!canManageSharedPost(state.user, post)) {
    setStatus(status, '글을 쓴 학생과 선생님이 이 글을 관리할 수 있어요.', true)
    return
  }
  if (button.dataset.edit) {
    editPost(post)
    setStatus(status, '')
    field.focus()
  } else {
    state.deletingId = post.id
    setStatus(deleteStatus, '')
    dialog.showModal()
  }
})

dialog.addEventListener('cancel', event => { if (state.busy) event.preventDefault() })
confirmDelete.addEventListener('click', async () => {
  const { revision, user, deletingId } = state
  if (state.busy || !user || !deletingId) return
  setBusy(true)
  setStatus(deleteStatus, '글을 지우고 있어요…')
  try {
    await deleteSharedPost(user, deletingId)
    if (revision !== state.revision) return
    if (state.editingId === deletingId) editPost()
    dialog.close()
    setStatus(status, '글을 지웠어요.')
  } catch (error) {
    if (revision === state.revision) setStatus(deleteStatus, sharedBoardErrorMessage(error), true)
  } finally {
    if (revision === state.revision) setBusy(false)
  }
})

function updateSession(user, message = '처음 화면에서 로그인하면 나눔 게시판을 이용할 수 있어요.') {
  stop()
  state.revision += 1
  Object.assign(state, { user, posts: [], deletingId: null })
  dialog.close()
  setBusy(false)
  editPost()
  renderPosts()
  setStatus(status, '')
  access.textContent = user ? '' : message
  access.hidden = Boolean(user)
  content.hidden = !user
  if (!user) return
  setStatus(listStatus, '친구들의 글을 불러오고 있어요…')
  const revision = state.revision
  stop = watchSharedPosts(user, posts => {
    if (revision !== state.revision) return
    state.posts = posts
    setStatus(listStatus, posts.length ? '' : '아직 나눈 글이 없어요.')
    renderPosts()
  }, error => {
    if (revision === state.revision) setStatus(listStatus, sharedBoardErrorMessage(error), true)
  })
}

if (auth) onAuthStateChanged(auth, user => updateSession(user), () => updateSession(null, '로그인 상태를 확인하지 못했어요.'))
else updateSession(null, 'Firebase 설정을 확인해 주세요.')
