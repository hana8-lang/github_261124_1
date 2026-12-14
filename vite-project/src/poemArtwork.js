const byteLimit = 8 * 1024 * 1024
const maxEdge = 1600

function artworkError(message) {
  return Object.assign(new Error(message), { code: 'poem/artwork' })
}

function supportedHeader(bytes) {
  const matches = (signature, offset = 0) => signature.every((value, index) => bytes[offset + index] === value)
  return matches([137, 80, 78, 71, 13, 10, 26, 10])
    || matches([255, 216, 255])
    || (matches([82, 73, 70, 70]) && matches([87, 69, 66, 80], 8))
}

export async function preparePoemArtwork(file) {
  if (file.size > byteLimit) throw artworkError('8MB 이하의 그림을 골라 주세요.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (!supportedHeader(bytes)) throw artworkError('PNG, JPG 또는 WEBP 그림을 골라 주세요.')
  const originalUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = originalUrl
    await image.decode()
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(image, 0, 0, width, height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob || blob.size >= 10 * 1024 * 1024) throw artworkError('조금 더 작은 그림을 골라 주세요.')
    return { blob, width, height, revision: crypto.randomUUID() }
  } catch (error) {
    if (error.code === 'poem/artwork') throw error
    throw artworkError('그림을 읽지 못했어요. 다른 이미지 파일을 골라 주세요.')
  } finally {
    URL.revokeObjectURL(originalUrl)
  }
}
