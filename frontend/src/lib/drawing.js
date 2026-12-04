// Kamera ustida aniqlangan qo'l, tana va yuz nuqtalarini chizish.
import { HAND_CONNECTIONS } from './landmarks'

const POSE_LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]

export function drawLandmarks(ctx, raw, width, height) {
  ctx.clearRect(0, 0, width, height)
  if (!raw) return
  ctx.lineCap = 'round'

  const pose = raw.pose?.landmarks?.[0]
  if (pose) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = 4
    for (const [a, b] of POSE_LINES) {
      const p = pose[a]
      const q = pose[b]
      if ((p.visibility ?? 1) < 0.4 || (q.visibility ?? 1) < 0.4) continue
      ctx.beginPath()
      ctx.moveTo(p.x * width, p.y * height)
      ctx.lineTo(q.x * width, q.y * height)
      ctx.stroke()
    }
  }

  const face = raw.face?.faceLandmarks?.[0]
  if (face) {
    ctx.fillStyle = 'rgba(147,197,253,0.55)'
    for (let i = 0; i < face.length; i += 6) {
      ctx.fillRect(face[i].x * width - 1, face[i].y * height - 1, 2, 2)
    }
  }

  const hands = raw.hand?.landmarks || []
  hands.forEach((lm, hi) => {
    const color = hi === 0 ? '#22d3ee' : '#a78bfa'
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath()
      ctx.moveTo(lm[a].x * width, lm[a].y * height)
      ctx.lineTo(lm[b].x * width, lm[b].y * height)
      ctx.stroke()
    }
    ctx.fillStyle = '#fff'
    for (const p of lm) {
      ctx.beginPath()
      ctx.arc(p.x * width, p.y * height, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}
