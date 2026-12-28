export function easeOutBack(t: number) {
  const x = Math.max(0, Math.min(1, t)) - 1
  return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2
}
export function stretch(elapsed: number, depth = .16, duration = .28) {
  const scaleY = elapsed < 0 ? 1 : 1 - depth * (1 - easeOutBack(elapsed / duration))
  return { scaleY, scaleX: 1 / scaleY }
}
export const followThrough = (seconds: number, frames: 1 | 2 = 2, fps = 60) => seconds - frames / fps
