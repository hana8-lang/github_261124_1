// Display-only cleanup for poem records that contain a middot entity as text.
export function poemDisplayText(value) {
  return String(value ?? '').replace(/\\?&(?:amp;)?#183;/gi, '\u00b7')
}
