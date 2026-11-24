// Keep pixels and undo history independent of page navigation and save attempts.
export function setupDrawingCanvas(root, draft = null) {
  const canvas = root.querySelector('#drawing-canvas')
  const ctx = canvas.getContext('2d')
  const bounds = canvas.getBoundingClientRect()
  canvas.width = draft?.width || Math.round(bounds.width * 2)
  canvas.height = draft?.height || Math.round(bounds.height * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const blank = canvas.toDataURL('image/png')
  let history = draft?.history?.slice() || [blank]
  let index = draft?.index ?? 0
  let tool = draft?.tool || 'pen'
  let disabled = false
  let stroke = null
  let restoring = false
  let disposed = false
  let restorePromise = Promise.resolve()
  const events = new AbortController()
  const color = root.querySelector('#draw-color')
  const brightness = root.querySelector('#draw-brightness')
  const opacity = root.querySelector('#draw-opacity')
  const size = root.querySelector('#draw-size')

  for (const [name, input, output, suffix] of [
    ['color', color], ['brightness', brightness, 'brightness-value', '%'],
    ['opacity', opacity, 'opacity-value', '%'], ['size', size, 'size-value', ''],
  ]) {
    if (draft?.settings?.[name]) input.value = draft.settings[name]
    if (output) {
      const update = () => { root.querySelector(`#${output}`).textContent = `${input.value}${suffix}` }
      input.addEventListener('input', update, { signal: events.signal })
      update()
    }
  }

  function refreshTools() {
    root.querySelector('[data-draw="pen"]').setAttribute('aria-pressed', String(tool === 'pen'))
    root.querySelector('[data-draw="eraser"]').setAttribute('aria-pressed', String(tool === 'eraser'))
    root.querySelector('[data-draw="undo"]').disabled = disabled || restoring || index === 0
    root.querySelector('[data-draw="redo"]').disabled = disabled || restoring || index === history.length - 1
  }

  function restore() {
    restoring = true
    refreshTools()
    restorePromise = new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => {
        if (!disposed) {
          ctx.clearRect(0, 0, canvas.width, canvas.height)
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
          restoring = false
          refreshTools()
        }
        resolve()
      }
      image.onerror = () => { restoring = false; refreshTools(); reject(new Error('그림을 다시 불러오지 못했어요.')) }
      image.src = history[index]
    })
    // Export still awaits this promise and can report restoration failures.
    restorePromise.catch(() => {})
  }

  function remember() {
    const image = canvas.toDataURL('image/png')
    if (image === history[index]) return
    history = history.slice(0, index + 1)
    history.push(image)
    index = history.length - 1
    refreshTools()
  }

  function position(event) {
    const rect = canvas.getBoundingClientRect()
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height }
  }

  function paint() {
    // Repaint the entire stroke once so low opacity does not accumulate per move.
    ctx.putImageData(stroke.before, 0, 0)
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = Number(size.value) * canvas.width / canvas.getBoundingClientRect().width
    ctx.globalAlpha = tool === 'eraser' ? 1 : Number(opacity.value) / 100
    ctx.filter = tool === 'eraser' ? 'none' : `brightness(${brightness.value}%)`
    ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color.value
    ctx.fillStyle = ctx.strokeStyle
    ctx.beginPath()
    const first = stroke.points[0]
    if (stroke.points.length === 1) {
      ctx.arc(first.x, first.y, ctx.lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.moveTo(first.x, first.y)
      stroke.points.slice(1).forEach(point => ctx.lineTo(point.x, point.y))
      ctx.stroke()
    }
    ctx.restore()
  }

  function stop() {
    if (!stroke) return
    stroke = null
    remember()
  }

  canvas.addEventListener('pointerdown', event => {
    if (disabled || restoring || stroke || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    stroke = { pointerId: event.pointerId, before: ctx.getImageData(0, 0, canvas.width, canvas.height), points: [position(event)] }
    paint()
  }, { signal: events.signal })
  canvas.addEventListener('pointermove', event => {
    if (!stroke || stroke.pointerId !== event.pointerId) return
    event.preventDefault()
    stroke.points.push(position(event))
    paint()
  }, { signal: events.signal })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, stop, { signal: events.signal })
  }

  root.querySelectorAll('[data-draw]').forEach(button => button.addEventListener('click', () => {
    if (disabled || restoring) return
    stop()
    const action = button.dataset.draw
    if (action === 'pen' || action === 'eraser') tool = action
    if (action === 'undo' && index > 0) { index -= 1; restore() }
    if (action === 'redo' && index < history.length - 1) { index += 1; restore() }
    if (action === 'clear') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); remember() }
    refreshTools()
  }, { signal: events.signal }))

  if (draft) restore()
  else refreshTools()

  return {
    capture() {
      stop()
      return {
        width: canvas.width, height: canvas.height, history: history.slice(), index, tool,
        settings: { color: color.value, brightness: brightness.value, opacity: opacity.value, size: size.value },
      }
    },
    setDisabled(value) { stop(); disabled = value; refreshTools() },
    async getPng() {
      stop()
      await restorePromise
      if (history[index] === blank) return null
      const paper = document.createElement('canvas')
      paper.width = canvas.width
      paper.height = canvas.height
      const paperContext = paper.getContext('2d')
      paperContext.fillStyle = '#ffffff'
      paperContext.fillRect(0, 0, paper.width, paper.height)
      paperContext.drawImage(canvas, 0, 0)
      const blob = await new Promise((resolve, reject) => paper.toBlob(value => {
        if (value) resolve(value)
        else reject(new Error('그림을 PNG로 변환하지 못했어요. 다시 시도해 주세요.'))
      }, 'image/png'))
      return { blob, width: paper.width, height: paper.height }
    },
    dispose() { disposed = true; events.abort() },
  }
}
