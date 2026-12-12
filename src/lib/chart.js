// SVG path for a bar whose data end (top) is rounded and whose baseline is square.
export function barPath(x, y, w, h, r = 4) {
  if (h <= 0) return ''
  const rr = Math.min(r, w / 2, h)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

// Same, for a horizontal bar growing to the right from x.
export function hbarPath(x, y, w, h, r = 4) {
  if (w <= 0) return ''
  const rr = Math.min(r, h / 2, w)
  return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`
}

// Rounds up to a tidy axis maximum, with a step that suits the size of the numbers.
export function niceMax(v, step) {
  const mag = 10 ** Math.floor(Math.log10(Math.max(v, 1)))
  const unit = step ?? (v / mag < 2 ? mag / 4 : v / mag < 5 ? mag / 2 : mag)
  return Math.max(unit, Math.ceil(v / unit) * unit)
}
