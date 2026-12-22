/** True when this browser can draw 3D. It can be switched off, or the graphics driver can be blocked. */
export function hasWebGl(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    // Browsers only allow a few of these at a time, so give it back.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}
