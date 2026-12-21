export function easeOutBack(t: number, s = 1.70158) {
  const c = Math.min(1, Math.max(0, t)) - 1;
  return c * c * ((s + 1) * c + s) + 1;
}
