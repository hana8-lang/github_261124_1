import './classFeaturePanel.css'
import { classFeatureDefaults, setClassFeature, watchClassFeatures } from './classFeatures.js'

export function mountClassFeaturePanel(panel, user) {
  const inputs = panel.querySelectorAll('input[role="switch"]')
  const status = panel.querySelector('#class-feature-status')
  const retry = panel.querySelector('#class-feature-retry')
  const events = new AbortController()
  let features = classFeatureDefaults
  let pending = null
  let ready = false
  let unsubscribe = () => {}

  function setStatus(message, error = false) {
    status.textContent = message
    status.classList.toggle('is-error', error)
  }

  function updateSwitches() {
    for (const input of inputs) {
      input.checked = pending?.key === input.name ? pending.enabled : features[input.name]
      input.disabled = !ready || Boolean(pending)
    }
  }

  function listen() {
    unsubscribe()
    ready = false
    retry.hidden = true
    setStatus('학급 설정을 불러오고 있어요…')
    updateSwitches()
    unsubscribe = watchClassFeatures(next => {
      if (events.signal.aborted) return
      features = next
      if (!ready) setStatus('스위치를 바꾸면 학생 화면에 바로 반영돼요.')
      ready = true
      updateSwitches()
    }, () => {
      if (events.signal.aborted) return
      ready = false
      retry.hidden = false
      setStatus('학급 설정을 불러오지 못했어요. 연결과 Firestore 규칙을 확인해 주세요.', true)
      updateSwitches()
    })
  }

  panel.addEventListener('change', async event => {
    const input = event.target
    if (!Object.hasOwn(classFeatureDefaults, input.name) || !ready || pending) return
    const previous = features
    pending = { key: input.name, enabled: input.checked }
    updateSwitches()
    setStatus('학급 설정을 저장하고 있어요…')
    try {
      const saved = await setClassFeature(user, pending.key, pending.enabled)
      if (events.signal.aborted) return
      if (features === previous) features = saved
      if (ready) setStatus('학급 설정을 저장했어요.')
    } catch {
      if (ready && !events.signal.aborted) setStatus('저장하지 못했어요. 스위치를 다시 바꿔 시도해 주세요.', true)
    } finally {
      pending = null
      if (!events.signal.aborted) updateSwitches()
    }
  }, { signal: events.signal })

  retry.addEventListener('click', listen, { signal: events.signal })
  listen()
  return () => { events.abort(); unsubscribe() }
}
