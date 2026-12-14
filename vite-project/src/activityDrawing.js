const revisionPattern = /^[a-z0-9_-]{1,128}$/i

export function activityDrawingPath(uid, activityId, revision) {
  const directory = `students/${uid}/activities/${activityId}`
  return revision && revisionPattern.test(revision) ? `${directory}/drawings/${revision}.png` : `${directory}/drawing.png`
}

export function ownedActivityDrawingPath(drawing, uid, activityId) {
  if (!uid || uid.includes('/') || !activityId || activityId.includes('/')) return ''
  const legacyPath = activityDrawingPath(uid, activityId)
  const path = drawing?.storagePath
  if (!path || path === legacyPath) return legacyPath
  const directory = `students/${uid}/activities/${activityId}/drawings/`
  const filename = typeof path === 'string' && path.startsWith(directory) ? path.slice(directory.length) : ''
  return filename.endsWith('.png') && revisionPattern.test(filename.slice(0, -4)) ? path : ''
}

export function activityDrawingUrl(drawing) {
  try {
    const url = new URL(drawing?.downloadURL)
    return url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}
