import { ACESFilmicToneMapping, PerspectiveCamera, WebGLRenderer } from 'three'
import { createPoemWorld } from './poemExplorerScenes.js'
import { poemMetaphorHint } from './poemMetaphor.js'

const pickupDistance = 1.45
const moveSpeed = 3.6
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyQ', 'KeyR'])
const itemLabels = { word: '시어', note: '영감 쪽지' }

export async function openPoemExplorer(themeId, { knownIds, signal, rainy = false }) {
  signal.throwIfAborted()
  const events = new AbortController()
  const listen = { signal: events.signal }
  const dialog = document.createElement('dialog')
  dialog.className = 'poem-explorer'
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

    dialog.innerHTML = `
      <header class="poem-explorer-header">
        <h2 id="poem-explorer-title" tabindex="-1">${world.title} 둘러보기</h2>
        <div class="poem-explorer-counts"><span data-count="word"></span><span data-count="note"></span></div>
      </header>
      <p class="poem-explorer-instructions">
        <span class="poem-explorer-keyboard-instructions">WASD·방향키로 이동 · 화면을 끌거나 Q·R로 둘러보기 · E로 담기</span>
        <span class="poem-explorer-touch-instructions">화살표로 이동 · 화면을 끌어 둘러보기</span>
      </p>
      <div class="poem-explorer-viewport"></div>
      <div class="poem-explorer-tools">
        <div class="poem-explorer-pad" role="group" aria-label="이동">
          <button type="button" class="tool-button" data-move="KeyW" aria-label="앞으로">↑</button>
          <button type="button" class="tool-button" data-move="KeyA" aria-label="왼쪽으로">←</button>
          <button type="button" class="tool-button" data-move="KeyS" aria-label="뒤로">↓</button>
          <button type="button" class="tool-button" data-move="KeyD" aria-label="오른쪽으로">→</button>
        </div>
        <p class="poem-explorer-pickup" role="status">빛나는 시어와 영감 쪽지에 가까이 가 보세요.</p>
        <button type="button" class="button button-primary" data-pickup disabled>소재 담기</button>
      </div>
      <ul class="poem-explorer-items" aria-label="모은 소재" hidden></ul>
      <div class="poem-explorer-actions"><button type="button" class="button button-secondary" data-finish>시상 카드로 돌아가기</button></div>`
    const viewport = dialog.querySelector('.poem-explorer-viewport')
    const pickup = dialog.querySelector('[data-pickup]')
    const finish = dialog.querySelector('[data-finish]')
    const status = dialog.querySelector('.poem-explorer-pickup')
    const list = dialog.querySelector('.poem-explorer-items')
    const canvas = renderer.domElement
    canvas.setAttribute('aria-label', `${world.title} 3D 공간`)
    viewport.append(canvas)

    const newItems = []
    const collected = new Set()
    const keys = new Set()
    const touchKeys = new Set()
    let nearby = null
    let drag = null

    function revealItem({ id, kind, text, model, marker }) {
      collected.add(id)
      model.visible = false
      marker.visible = false
      const entry = document.createElement('li')
      const label = document.createElement('strong')
      label.textContent = `${itemLabels[kind]} · ${text}`
      const hint = document.createElement('small')
      hint.textContent = poemMetaphorHint({ id, kind, text })
      entry.append(label, hint)
      list.append(entry)
      list.hidden = false
    }

    function updateCounts() {
      for (const [kind, label] of Object.entries(itemLabels)) {
        const matching = items.filter(item => item.kind === kind)
        const count = matching.filter(item => collected.has(item.id)).length
        dialog.querySelector(`[data-count="${kind}"]`).textContent = `${label} ${count}/${matching.length}`
      }
    }

    function pickupMessage() {
      return collected.size === items.length ? '이 공간의 소재를 모두 모았어요.' : '빛나는 시어와 영감 쪽지에 가까이 가 보세요.'
    }

    function collectNearby() {
      if (!nearby) return
      const { id, kind, text } = nearby
      revealItem(nearby)
      newItems.push({ id, kind, text, hint: poemMetaphorHint(nearby) })
      nearby = null
      pickup.disabled = true
      finish.textContent = '시상에 담고 돌아가기'
      updateCounts()
      status.textContent = collected.size === items.length ? pickupMessage() : `${itemLabels[kind]}를 담았어요. ${text}`
    }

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
      const { position } = camera
      if (canWalk(position.x + dx, position.z)) position.x += dx
      if (canWalk(position.x, position.z + dz)) position.z += dz
    }

    function resetInput() {
      keys.clear()
      touchKeys.clear()
      drag = null
    }

    for (const item of items) {
      if (knownIds.has(item.id)) revealItem(item)
    }
    updateCounts()
    status.textContent = pickupMessage()
    pickup.addEventListener('click', collectNearby, listen)
    finish.addEventListener('click', () => dialog.close(), listen)
    dialog.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'KeyE' || movementKeys.has(event.code)) event.preventDefault()
      if (movementKeys.has(event.code)) keys.add(event.code)
      if (event.code === 'KeyE' && !event.repeat) collectNearby()
    }, listen)
    dialog.addEventListener('keyup', event => keys.delete(event.code), listen)
    window.addEventListener('blur', resetInput, listen)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetInput()
    }, listen)
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return
      canvas.setPointerCapture(event.pointerId)
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }, listen)
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return
      camera.rotation.y -= (event.clientX - drag.x) * .005
      const pitch = camera.rotation.x - (event.clientY - drag.y) * .005
      camera.rotation.x = Math.max(-1.1, Math.min(1.1, pitch))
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
      camera.rotation.y += (Number(keys.has('KeyQ')) - Number(keys.has('KeyR'))) * 1.65 * elapsed
      const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')
      const right = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
      if (forward || right) walk(forward, right, moveSpeed * elapsed)
      rain?.update(elapsed, camera.position)

      let nearest = null
      let distance = pickupDistance
      for (const [index, item] of items.entries()) {
        if (collected.has(item.id)) continue
        item.model.position.y = 1.24 + .12 * Math.sin(time * .0028 + index)
        item.model.rotation.y = time * .0011 + index
        const gap = Math.hypot(camera.position.x - item.x, camera.position.z - item.z)
        if (gap < distance) {
          nearest = item
          distance = gap
        }
      }
      if (nearby !== nearest) {
        nearby = nearest
        pickup.disabled = !nearby
        status.textContent = nearby ? `${itemLabels[nearby.kind]} · ${nearby.text} — ${poemMetaphorHint(nearby)}` : pickupMessage()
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
