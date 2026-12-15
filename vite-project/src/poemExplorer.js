import { ACESFilmicToneMapping, PerspectiveCamera, Vector3, WebGLRenderer } from 'three'
import { createPoemWorld } from './poemExplorerScenes.js'
import { poemMetaphorNudge, poemSceneLens } from './poemMetaphor.js'
import { renderBadge } from './badges.js'

const sceneDistance = 2.65
const moveSpeed = 3.6
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])
const lensLabels = { dawn: '이른 아침의 고요', sunset: '노을 지는 오후', afterRain: '비 온 뒤 맑음' }

export async function openPoemExplorer(themeId, { signal, rainy = false, writerType = null }) {
  signal.throwIfAborted()
  const events = new AbortController()
  const listen = { signal: events.signal }
  const dialog = document.createElement('dialog')
  dialog.className = 'poem-explorer'
    dialog.dataset.visualStyle = 'clay'
  dialog.setAttribute('aria-labelledby', 'poem-explorer-title')
  let renderer
  let world
  let resizeObserver

  try {
    renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
    renderer.toneMapping = ACESFilmicToneMapping
    world = createPoemWorld(themeId, { rainy })
    const { scene, start, bounds, obstacles, items, rain } = world
    const camera = new PerspectiveCamera(62, 1, .08, 50)
    camera.position.set(start.x, 1.57, start.z)
    camera.rotation.order = 'YXZ'
    let cameraYawOffset = 0
    let cameraPitchOffset = 0

    dialog.innerHTML = `
      <header class="poem-explorer-header">
        <div class="poem-explorer-title-wrap"><p>시인의 관찰 노트 <span>· 3D FIELD NOTES</span></p><h2 id="poem-explorer-title" tabindex="-1">${world.title} 둘러보기</h2></div>
        <div class="poem-style-switch" role="group" aria-label="공간 스타일">
          <button type="button" data-style="clay" aria-pressed="true">점토 스타일</button>
          <button type="button" data-style="storybook" aria-pressed="false">동화책 스타일</button>
        </div>
      </header>
      <p class="poem-explorer-instructions">
        <span class="poem-explorer-keyboard-instructions">WASD·방향키로 걸어 보고, 화면 속 나무·벤치·물결 가까이 가거나 눌러 보세요.</span>
        <span class="poem-explorer-touch-instructions">화살표로 걷거나 화면 속 사물을 눌러 보세요. 화면을 끌어 둘러볼 수도 있어요.</span>
      </p>
      <div class="poem-explorer-viewport"></div>
      <div class="poem-explorer-tools">
        <div class="poem-explorer-pad" role="group" aria-label="이동">
          <button type="button" class="tool-button" data-move="KeyW" aria-label="앞으로">↑</button>
          <button type="button" class="tool-button" data-move="KeyA" aria-label="왼쪽으로">←</button>
          <button type="button" class="tool-button" data-move="KeyS" aria-label="뒤로">↓</button>
          <button type="button" class="tool-button" data-move="KeyD" aria-label="오른쪽으로">→</button>
        </div>
        <p class="poem-explorer-pickup" role="status">공간 속 사물에 가까이 가거나 눌러 비유 씨앗을 만나 보세요.</p>
      </div>
      <section class="poem-scene-card" aria-live="polite" aria-label="비유 씨앗과 마음 질문">
        <p class="poem-scene-card-kicker">비유 씨앗 · 마음 렌즈</p>
        <h3 data-scene-seed>천천히 둘러보며 마음이 머무는 장면을 찾아보세요.</h3>
        <p data-scene-question>어떤 사물이 오늘의 마음과 닮아 있나요?</p>
        <p class="poem-scene-nudge">${poemMetaphorNudge(writerType)}</p>
        <div class="poem-scene-badge-toast" data-scene-badge-toast hidden>${renderBadge('seedling-poet', { compact: true })}<span data-scene-badge-message></span></div>
        <div class="poem-time-lenses" role="group" aria-label="시적 시간대">
          <span>오늘의 빛</span>
          <button type="button" data-lens="dawn" aria-pressed="true">이른 아침의 고요</button>
          <button type="button" data-lens="sunset" aria-pressed="false">노을 지는 오후</button>
          <button type="button" data-lens="afterRain" aria-pressed="false">비 온 뒤 맑음</button>
        </div>
        <label>나만의 한 줄 적기<textarea data-scene-line maxlength="160" rows="2" placeholder="떠오른 한 줄을 짧게 적어 보세요."></textarea></label>
        <button type="button" class="button button-primary" data-scene-launch disabled>이 장면으로 시 짓기</button>
      </section>
      <div class="poem-explorer-actions"><button type="button" class="button button-secondary" data-finish>시상 카드로 돌아가기</button></div>`
    const viewport = dialog.querySelector('.poem-explorer-viewport')
    const finish = dialog.querySelector('[data-finish]')
    const status = dialog.querySelector('.poem-explorer-pickup')
    const seedLabel = dialog.querySelector('[data-scene-seed]')
    const questionLabel = dialog.querySelector('[data-scene-question]')
    const sceneCard = dialog.querySelector('.poem-scene-card')
    const lineField = dialog.querySelector('[data-scene-line]')
    const launchButton = dialog.querySelector('[data-scene-launch]')
    const badgeToast = dialog.querySelector('[data-scene-badge-toast]')
    const badgeMessage = dialog.querySelector('[data-scene-badge-message]')
    const styleButtons = dialog.querySelectorAll('[data-style]')
    const lensButtons = dialog.querySelectorAll('[data-lens]')
    const canvas = renderer.domElement
    canvas.setAttribute('aria-label', `${world.title} 3D 공간`)
    viewport.append(canvas)

    const newItems = []
    const keys = new Set()
    const touchKeys = new Set()
    let nearby = null
    let selected = null
    let selectedLens = 'dawn'
    let drag = null
    let firstLineAnnounced = false

    function keepSeed(item, content) {
      const stored = newItems.find(saved => saved.id === item.id)
      if (stored) return stored
      const seed = { id: item.id, kind: 'word', text: content.seed, hint: content.question }
      newItems.push(seed)
      status.textContent = `🌱 말씨앗 ${newItems.length} 주움! (나만의 시 재료 +1)`
      return seed
    }

    function selectScene(item) {
      if (!item) return
      selected = item
      const content = poemSceneLens(item, themeId)
      const alreadyKept = newItems.some(saved => saved.id === item.id)
      keepSeed(item, content)
      badgeToast.hidden = false
      badgeMessage.textContent = firstLineAnnounced
        ? '새싹 시인 뱃지와 함께 첫 비유 한 줄을 남겼어요.'
        : '새싹 시인 뱃지와 함께 비유 씨앗을 모아요.'
      seedLabel.textContent = content.seed
      questionLabel.textContent = content.question
      lineField.value = ''
      launchButton.disabled = false
      sceneCard.classList.remove('is-awake')
      void sceneCard.offsetWidth
      sceneCard.classList.add('is-awake')
      status.textContent = alreadyKept
        ? `재료함에 말씨앗 ${newItems.length}개가 있어요. ${item.text}를 보고 한 줄을 떠올려 보세요.`
        : `🌱 말씨앗 ${newItems.length} 주움! (나만의 시 재료 +1)`
    }

    function sendSceneToPoem() {
      const line = lineField.value.trim()
      if (!selected) return
      if (!line) {
        status.textContent = '내가 떠올린 한 줄을 먼저 적어 주세요.'
        lineField.focus()
        return
      }
      const content = poemSceneLens(selected, themeId)
      const stored = keepSeed(selected, content)
      stored.line = line
      stored.launch = { lens: lensLabels[selectedLens], seed: content.seed, question: content.question, line }
      dialog.close()
    }

    lineField.addEventListener('input', () => {
      if (!lineField.value.trim()) return
      const stored = newItems.find(item => item.id === selected?.id)
      if (stored) stored.line = lineField.value.trim()
      if (firstLineAnnounced) return
      firstLineAnnounced = true
      status.textContent = '✨ 첫 비유 한 줄 건짐!'
      badgeToast.hidden = false
      badgeMessage.textContent = '새싹 시인 뱃지와 함께 첫 비유 한 줄을 남겼어요.'
    }, listen)

    function canWalk(x, z) {
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false
      return !obstacles.some(obstacle => Math.abs(x - obstacle.x) < obstacle.width / 2 + .26 &&
        Math.abs(z - obstacle.z) < obstacle.depth / 2 + .26)
    }

    function walk(forward, right, distance) {
      const yaw = camera.rotation.y
      const magnitude = Math.hypot(forward, right) || 1
      const dx = (Math.cos(yaw) * right - Math.sin(yaw) * forward) * distance / magnitude
      const dz = (-Math.sin(yaw) * right - Math.cos(yaw) * forward) * distance / magnitude
      world.moveCompanion(dx, dz)
    }

    function canPlaceCamera(x, z) {
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false
      return !obstacles.some(obstacle => Math.abs(x - obstacle.x) < obstacle.width / 2 + .26 &&
        Math.abs(z - obstacle.z) < obstacle.depth / 2 + .26)
    }

    function followCompanion(elapsed) {
      const pose = world.getCompanionPose()
      const viewYaw = pose.yaw - Math.PI + cameraYawOffset
      let followDistance = 3.25
      while (followDistance > 1.65 && !canPlaceCamera(
        pose.x + Math.sin(viewYaw) * followDistance * Math.cos(cameraPitchOffset),
        pose.z + Math.cos(viewYaw) * followDistance * Math.cos(cameraPitchOffset),
      )) followDistance -= .4
      const horizontalDistance = followDistance * Math.cos(cameraPitchOffset)
      const cameraTarget = new Vector3(pose.x + Math.sin(viewYaw) * horizontalDistance,
        pose.y + 2.45 + Math.sin(cameraPitchOffset) * followDistance,
        pose.z + Math.cos(viewYaw) * horizontalDistance)
      camera.position.lerp(cameraTarget, Math.min(1, elapsed * 8))
      camera.lookAt(
        pose.x - Math.sin(viewYaw) * 1.35,
        pose.y + 1.05 + Math.sin(cameraPitchOffset) * 1.4,
        pose.z - Math.cos(viewYaw) * 1.35,
      )
    }

    function resetInput() {
      keys.clear()
      touchKeys.clear()
      drag = null
    }
    dialog.addEventListener('close', resetInput, listen)
    dialog.addEventListener('cancel', resetInput, listen)

    status.textContent = 'WASD·방향키로 걷거나 화면 속 나무·벤치·물결을 눌러 보세요.'
    for (const button of styleButtons) {
      button.addEventListener('click', () => {
        world.setVisualStyle(button.dataset.style)
        for (const candidate of styleButtons) candidate.setAttribute('aria-pressed', String(candidate === button))
        dialog.dataset.visualStyle = button.dataset.style
        canvas.style.filter = button.dataset.style === 'storybook'
          ? 'saturate(1.08) contrast(.97) brightness(1.1) sepia(.035)'
          : 'saturate(.96) contrast(1.01)'
      }, listen)
    }
    for (const button of lensButtons) {
      button.addEventListener('click', () => {
        selectedLens = button.dataset.lens
        world.setMoodLens(selectedLens)
        for (const candidate of lensButtons) candidate.setAttribute('aria-pressed', String(candidate === button))
      }, listen)
    }
    launchButton.addEventListener('click', sendSceneToPoem, listen)
    finish.addEventListener('click', () => dialog.close(), listen)
    dialog.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (movementKeys.has(event.code)) event.preventDefault()
      if (movementKeys.has(event.code)) keys.add(event.code)
    }, listen)
    dialog.addEventListener('keyup', event => keys.delete(event.code), listen)
    window.addEventListener('blur', resetInput, listen)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetInput()
    }, listen)
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return
      canvas.setPointerCapture(event.pointerId)
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY }
    }, listen)
    canvas.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return
      const clicked = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8
      if (clicked) {
        const rect = canvas.getBoundingClientRect()
        let candidate = null
        let nearestPixels = 58
        for (const item of items) {
          const projected = new Vector3(item.x, .56, item.z).project(camera)
          if (projected.z < -1 || projected.z > 1) continue
          const x = rect.left + (projected.x + 1) * rect.width / 2
          const y = rect.top + (1 - projected.y) * rect.height / 2
          const gap = Math.hypot(event.clientX - x, event.clientY - y)
          if (gap < nearestPixels) { candidate = item; nearestPixels = gap }
        }
        if (candidate) selectScene(candidate)
      }
    }, listen)
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return
      cameraYawOffset -= (event.clientX - drag.x) * .005
      cameraPitchOffset = Math.max(-.28, Math.min(.35, cameraPitchOffset + (event.clientY - drag.y) * .003))
      drag.x = event.clientX
      drag.y = event.clientY
    }, listen)
    canvas.addEventListener('lostpointercapture', event => {
      if (drag?.id === event.pointerId) drag = null
    }, listen)
    for (const button of dialog.querySelectorAll('[data-move]')) {
      const { move } = button.dataset
      button.addEventListener('pointerdown', event => {
        button.setPointerCapture(event.pointerId)
        touchKeys.add(move)
      }, listen)
      button.addEventListener('lostpointercapture', () => touchKeys.delete(move), listen)
      button.addEventListener('click', event => {
        if (event.detail !== 0) return
        walk(Number(move === 'KeyW') - Number(move === 'KeyS'), Number(move === 'KeyD') - Number(move === 'KeyA'), .45)
      }, listen)
    }

    function resize() {
      const { clientWidth: width, clientHeight: height } = viewport
      if (width === 0 || height === 0) return
      renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio || 1, 1.5))
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }

    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
    signal.addEventListener('abort', () => dialog.close(), listen)
    document.body.append(dialog)
    dialog.showModal()
    dialog.querySelector('h2').focus({ preventScroll: true })
    resize()
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(viewport)

    let lastFrame
    const pressed = (code, arrow) => Number(keys.has(code) || keys.has(arrow) || touchKeys.has(code))
    renderer.setAnimationLoop(time => {
      const elapsed = lastFrame === undefined ? 0 : Math.min((time - lastFrame) / 1000, .05)
      lastFrame = time
      const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')
      const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
      if (forward || right) walk(forward, right, moveSpeed * elapsed)
      rain?.update(elapsed, camera.position)
      world.updateLens(elapsed)
      world.updateSeeds(time)
      world.updateCompanion(elapsed)
      followCompanion(elapsed)

      let nearest = null
      let distance = sceneDistance
      for (const item of items) {
        const gap = Math.hypot(camera.position.x - item.x, camera.position.z - item.z)
        if (gap < distance) {
          nearest = item
          distance = gap
        }
      }
      if (nearby !== nearest) {
        nearby = nearest
        if (nearby && selected?.id !== nearby.id) selectScene(nearby)
        else if (!nearby && !selected) status.textContent = '공간 속 사물에 가까이 가거나 눌러 비유 씨앗을 만나 보세요.'
      }
      renderer.render(scene, camera)
    })

    await closed
    return newItems
  } finally {
    renderer?.setAnimationLoop(null)
    resizeObserver?.disconnect()
    events.abort()
    world?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss()
    dialog.remove()
  }
}
