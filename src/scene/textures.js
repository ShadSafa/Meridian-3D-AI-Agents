import * as THREE from 'three'

export const UI_FONT = 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif'

export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  if (draw) draw(canvas.getContext('2d'), width, height)
  return texture
}

// Crisp lettering on a transparent background, for wall signage.
export function wallText(text, { color, weight = 800, size = 150, width = 1024, height = 256, letterSpacing = 0 } = {}) {
  return canvasTexture(width, height, (ctx, w, h) => {
    ctx.font = `${weight} ${size}px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.letterSpacing = `${letterSpacing}px`
    ctx.fillStyle = color
    ctx.fillText(text, w / 2, h / 2)
  })
}

// A soft daytime skyline for the office windows.
export function skylineTexture(seed = 1) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#cfe3f3')
    sky.addColorStop(0.7, '#eef4f9')
    sky.addColorStop(1, '#f7f7f8')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    let x = -10
    let s = seed
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    while (x < w) {
      const bw = 40 + rnd() * 70
      const bh = 120 + rnd() * 240
      ctx.fillStyle = rnd() > 0.5 ? '#d5dbe3' : '#e0e5eb'
      ctx.fillRect(x, h - bh, bw, bh)
      ctx.fillStyle = rnd() > 0.7 ? 'rgba(242,107,58,0.35)' : 'rgba(255,255,255,0.75)'
      for (let wy = h - bh + 14; wy < h - 10; wy += 22) {
        for (let wx = x + 8; wx < x + bw - 10; wx += 16) if (rnd() > 0.55) ctx.fillRect(wx, wy, 7, 10)
      }
      x += bw + 6
    }
  })
}

// Brand wordmark with an accent dot, e.g. "orbit•".
export function brandText(text, { ink, accent, size = 170 }) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.font = `800 ${size}px ${UI_FONT}`
    ctx.textBaseline = 'alphabetic'
    const textWidth = ctx.measureText(text).width
    const dot = size * 0.16
    const x = (w - textWidth - dot * 3) / 2
    const baseline = h / 2 + size * 0.36
    ctx.fillStyle = ink
    ctx.fillText(text, x, baseline)
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x + textWidth + dot * 1.6, baseline - dot, dot, 0, Math.PI * 2)
    ctx.fill()
  })
}

// Warm oak floorboards with staggered joints and soft grain, drawn once.
// A floor texture for any floor choice (see src/officeLook.js): wood boards, or a speckled concrete or carpet.
export function floorTexture(spec) {
  if (spec.tones) return woodTexture(spec)
  const texture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = spec.base
    ctx.fillRect(0, 0, w, h)
    let s = 5
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    for (let i = 0; i < 5200; i++) {
      ctx.globalAlpha = 0.25 + rnd() * 0.3
      ctx.fillStyle = spec.speck[i % spec.speck.length]
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3)
    }
    ctx.globalAlpha = 1
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function woodTexture(spec = {}) {
  const texture = canvasTexture(1024, 1024, (ctx, w, h) => {
    const tones = spec.tones ?? ['#c9a37c', '#c09670', '#d1ad86', '#bb8f69', '#c6a07a', '#cda882']
    const rows = 8
    const rowH = h / rows
    let s = 11
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 400
      while (x < w) {
        const len = 360 + rnd() * 420
        ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]
        ctx.fillRect(x, r * rowH, len, rowH)
        ctx.globalAlpha = 0.08
        for (let g = 0; g < 9; g++) {
          ctx.strokeStyle = rnd() > 0.5 ? (spec.grain ?? '#7a5435') : (spec.tones ? '#f3dcc0' : '#f3dcc0')
          ctx.lineWidth = 1 + rnd() * 2
          ctx.beginPath()
          const gy = r * rowH + 6 + rnd() * (rowH - 12)
          ctx.moveTo(x, gy)
          ctx.bezierCurveTo(x + len * 0.3, gy + (rnd() - 0.5) * 10, x + len * 0.7, gy + (rnd() - 0.5) * 10, x + len, gy)
          ctx.stroke()
        }
        ctx.globalAlpha = 0.35
        ctx.fillStyle = spec.edge ?? '#6b4a30'
        ctx.fillRect(x, r * rowH, 2, rowH)
        ctx.globalAlpha = 1
        x += len
      }
      ctx.fillStyle = 'rgba(90,60,38,0.4)'
      ctx.fillRect(0, r * rowH, w, 2)
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}
