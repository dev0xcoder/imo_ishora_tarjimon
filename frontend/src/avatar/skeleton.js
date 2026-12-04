// Avatar uchun animatsiya ma'lumotlarini tayyorlash (three.js'ga bog'liq emas, test qilinadi).
//
// Yozib olingan landmark kadrlari avatar fazosiga o'tkaziladi:
//   yelkalar markazi -> (0, SHOULDER_Y, 0), yelka kengligi -> SW metr,
//   X - tomoshabinga nisbatan o'ngga, Y - yuqoriga, Z - tomoshabin tomonga.
// Kamera tasviri ko'zgu emas, shuning uchun avatar imo-ishora qiluvchini qarshidan ko'rgandek ko'rsatadi.
import { P, trimInactive } from '../lib/landmarks'

export const SHOULDER_Y = 1.4
export const SW = 0.36
export const TARGET_FPS = 30
const POSE_Z_SCALE = 0.45
const HAND_Z_SCALE = 1.0
const MIN_WRIST_Z = 0.06

// ------------------------------------------------------------ vektor yordamchilari
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const lerp = (a, b, t) => a + (b - a) * t
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const smoothstep = (t) => t * t * (3 - 2 * t)

// ------------------------------------------------------------ dam olish holati
// Bo'shashgan qo'l shabloni (bilak koordinatalarida): x - bosh barmoq tomoni, y - barmoqlar yo'nalishi, z - kaft tomoni
const HAND_TEMPLATE = (() => {
  const pts = [[0, 0, 0]]
  // bosh barmoq: CMC, MCP, IP, uchi
  pts.push([0.022, 0.028, 0.01], [0.038, 0.05, 0.022], [0.046, 0.068, 0.03], [0.05, 0.086, 0.034])
  const fingers = [
    { x: 0.024, base: 0.09, l: [0.042, 0.026, 0.021] },
    { x: 0.007, base: 0.094, l: [0.046, 0.029, 0.022] },
    { x: -0.01, base: 0.09, l: [0.043, 0.027, 0.021] },
    { x: -0.026, base: 0.082, l: [0.034, 0.021, 0.019] },
  ]
  for (const f of fingers) {
    let y = f.base
    let z = 0
    pts.push([f.x, y, z])
    const curl = [0.25, 0.45, 0.4]
    let ang = 0
    for (let i = 0; i < 3; i++) {
      ang += curl[i]
      y += f.l[i] * Math.cos(ang)
      z += f.l[i] * Math.sin(ang)
      pts.push([f.x * (1 - 0.05 * (i + 1)), y, z])
    }
  }
  return pts
})()

/** Tirsak va bilak asosida bo'shashgan qo'lni yaratadi. side: 'l' | 'r' */
export function restHand(elbow, wrist, side) {
  const dir = norm(sub(wrist, elbow))
  let thumb = [0, 0, 1]
  thumb = norm(sub(thumb, mul(dir, dot(thumb, dir))))
  let palm = norm(cross(thumb, dir))
  if ((side === 'l' && palm[0] > 0) || (side === 'r' && palm[0] < 0)) palm = mul(palm, -1)
  return HAND_TEMPLATE.map(([x, y, z]) => add(wrist, add(mul(thumb, x), add(mul(dir, y), mul(palm, z)))))
}

export function restFrame() {
  const pose = [
    [0, 1.63, 0.05], // burun
    [SW / 2, SHOULDER_Y, 0], // chap yelka (tomoshabinga o'ngda)
    [-SW / 2, SHOULDER_Y, 0],
    [0.215, 1.13, -0.01],
    [-0.215, 1.13, -0.01],
    [0.225, 0.88, 0.05],
    [-0.225, 0.88, 0.05],
    [0.12, 0.93, 0],
    [-0.12, 0.93, 0],
  ]
  return {
    pose,
    lh: restHand(pose[P.LEL], pose[P.LWR], 'l'),
    rh: restHand(pose[P.REL], pose[P.RWR], 'r'),
    face: null,
    head: null,
    lhRest: true,
    rhRest: true,
  }
}

// ------------------------------------------------------------ yozuvni avatar fazosiga o'tkazish
function median(arr) {
  if (!arr.length) return 0
  const s = [...arr].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function reference(frames) {
  const cx = []
  const cy = []
  const cz = []
  const w = []
  for (const f of frames) {
    if (!f.pose) continue
    const a = f.pose[P.LSH]
    const b = f.pose[P.RSH]
    const ww = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (ww < 1e-3) continue
    cx.push((a[0] + b[0]) / 2)
    cy.push((a[1] + b[1]) / 2)
    cz.push((a[2] + b[2]) / 2)
    w.push(ww)
  }
  if (!w.length) return { cx: 0.66, cy: 0.55, cz: 0, w: 0.3 }
  return { cx: median(cx), cy: median(cy), cz: median(cz), w: median(w) }
}

function interpolateGaps(list, maxGap) {
  const idx = []
  list.forEach((v, i) => v && idx.push(i))
  for (let k = 0; k < idx.length - 1; k++) {
    const a = idx[k]
    const b = idx[k + 1]
    const gap = b - a - 1
    if (gap > 0 && gap <= maxGap) {
      for (let j = 1; j <= gap; j++) {
        const t = j / (gap + 1)
        list[a + j] = list[a].map((p, n) => lerp3(p, list[b][n], t))
      }
    }
  }
}

function fillNearest(list) {
  let last = null
  for (let i = 0; i < list.length; i++) {
    if (list[i]) last = list[i]
    else if (last) list[i] = last
  }
  last = null
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]) last = list[i]
    else if (last) list[i] = last
  }
}

function smoothPoints(list, radius = 2) {
  if (list.length < 3) return list
  return list.map((pts, i) => {
    if (!pts) return pts
    const out = pts.map(() => [0, 0, 0])
    let n = 0
    for (let k = -radius; k <= radius; k++) {
      const q = list[i + k]
      if (!q) continue
      for (let j = 0; j < pts.length; j++) {
        out[j][0] += q[j][0]
        out[j][1] += q[j][1]
        out[j][2] += q[j][2]
      }
      n++
    }
    return out.map((p) => mul(p, 1 / n))
  })
}

/**
 * Yozib olingan imo-ishora kadrlarini avatar kadrlariga aylantiradi.
 * @returns {{frames: object[], fps: number}}
 */
export function prepareClip(rawFrames, fps = 30) {
  const frames = trimInactive(rawFrames)
  if (!frames.length) return { frames: [], fps }
  const ref = reference(frames)
  const s = SW / ref.w
  const toA = ([x, y, z], zScale = POSE_Z_SCALE) => [(x - ref.cx) * s, SHOULDER_Y - (y - ref.cy) * s, -(z - ref.cz) * s * zScale]

  const poses = frames.map((f) => (f.pose ? f.pose.map((p) => toA(p)) : null))
  interpolateGaps(poses, 15)
  fillNearest(poses)
  const rest = restFrame()
  for (let i = 0; i < poses.length; i++) if (!poses[i]) poses[i] = rest.pose

  const mapHand = (h, i, wristIdx) => {
    if (!h) return null
    const w = h[0]
    const wx = (w[0] - ref.cx) * s
    const wy = SHOULDER_Y - (w[1] - ref.cy) * s
    const wz = Math.max(poses[i][wristIdx][2], MIN_WRIST_Z)
    return h.map((p) => [wx + (p[0] - w[0]) * s, wy - (p[1] - w[1]) * s, wz - (p[2] - w[2]) * s * HAND_Z_SCALE])
  }
  const lhs = frames.map((f, i) => mapHand(f.lh, i, P.LWR))
  const rhs = frames.map((f, i) => mapHand(f.rh, i, P.RWR))
  interpolateGaps(lhs, 12)
  interpolateGaps(rhs, 12)

  const sPoses = smoothPoints(poses, 2)
  const sL = smoothPoints(lhs, 1)
  const sR = smoothPoints(rhs, 1)

  const out = frames.map((f, i) => {
    const pose = sPoses[i].map((p) => [...p])
    // bilakni qo'l modeli bilagiga moslash (aniqroq)
    if (sL[i]) pose[P.LWR] = sL[i][0]
    if (sR[i]) pose[P.RWR] = sR[i][0]
    return {
      pose,
      lh: sL[i] || restHand(pose[P.LEL], pose[P.LWR], 'l'),
      rh: sR[i] || restHand(pose[P.REL], pose[P.RWR], 'r'),
      lhRest: !sL[i],
      rhRest: !sR[i],
      face: f.face || null,
      head: f.head || null,
    }
  })
  return { frames: resampleFrames(out, fps, TARGET_FPS), fps: TARGET_FPS }
}

// ------------------------------------------------------------ interpolyatsiya
const lerpArr = (a, b, t) => (a && b ? a.map((v, i) => lerp(v, b[i], t)) : t < 0.5 ? a : b)

export function lerpFrame(a, b, t) {
  return {
    pose: a.pose.map((p, i) => lerp3(p, b.pose[i], t)),
    lh: a.lh.map((p, i) => lerp3(p, b.lh[i], t)),
    rh: a.rh.map((p, i) => lerp3(p, b.rh[i], t)),
    lhRest: t < 0.5 ? a.lhRest : b.lhRest,
    rhRest: t < 0.5 ? a.rhRest : b.rhRest,
    face: a.face || b.face ? lerpArr(a.face || new Array(14).fill(0), b.face || new Array(14).fill(0), t) : null,
    head: a.head || b.head ? lerpArr(a.head || [0, 0, 0], b.head || [0, 0, 0], t) : null,
  }
}

export function resampleFrames(frames, fromFps, toFps) {
  if (frames.length < 2 || Math.abs(fromFps - toFps) < 0.5) return frames
  const n = Math.max(2, Math.round(((frames.length - 1) * toFps) / fromFps) + 1)
  const out = []
  for (let i = 0; i < n; i++) {
    const src = (i * (frames.length - 1)) / (n - 1)
    const lo = Math.floor(src)
    const hi = Math.min(lo + 1, frames.length - 1)
    out.push(lerpFrame(frames[lo], frames[hi], src - lo))
  }
  return out
}

/**
 * Bir nechta imo-ishorani silliq o'tishlar bilan bitta vaqt chizig'iga birlashtiradi.
 * @param {{word: string, frames: object[], kind?: string}[]} clips
 */
export function buildTimeline(clips, { transition = 10, letterTransition = 6, restHold = 8 } = {}) {
  const rest = restFrame()
  const frames = []
  const segments = []
  const pushTransition = (from, to, n) => {
    for (let i = 1; i <= n; i++) frames.push({ ...lerpFrame(from, to, smoothstep(i / (n + 1))), seg: -1 })
  }
  for (let i = 0; i < restHold; i++) frames.push({ ...rest, seg: -1 })
  let prev = rest
  clips.forEach((clip, idx) => {
    if (!clip.frames.length) return
    pushTransition(prev, clip.frames[0], clip.kind === 'letter' ? letterTransition : transition)
    const start = frames.length
    for (const f of clip.frames) frames.push({ ...f, seg: idx })
    segments.push({ index: idx, word: clip.word, start, end: frames.length - 1 })
    prev = clip.frames[clip.frames.length - 1]
  })
  pushTransition(prev, rest, transition + 4)
  for (let i = 0; i < restHold; i++) frames.push({ ...rest, seg: -1 })
  return { frames, segments, fps: TARGET_FPS }
}
