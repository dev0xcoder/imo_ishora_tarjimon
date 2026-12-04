// Landmark kadrlari bilan ishlash: MediaPipe natijasini backend kutayotgan ixcham formatga aylantirish.
//
// Kadr formati:
//   { t, pose: [[x,y,z]*9] | null, lh: [[x,y,z]*21] | null, rh: ..., face: [14] | null, head: [3] | null }
// x tasvir nisbatiga (kenglik/balandlik) ko'paytiriladi, shunda x va y bir xil masshtabda bo'ladi.
// lh/rh - imo-ishora qiluvchining HAQIQIY chap/o'ng qo'li (kamera ko'zgu bo'lmagan tasvir asosida).

// MediaPipe Pose indekslari: burun, chap/o'ng yelka, chap/o'ng tirsak, chap/o'ng bilak, chap/o'ng son
export const POSE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24]
export const P = { NOSE: 0, LSH: 1, RSH: 2, LEL: 3, REL: 4, LWR: 5, RWR: 6, LHIP: 7, RHIP: 8 }

// Yuz ifodasi uchun ishlatiladigan blendshape'lar (o'zbek imo-ishora tilida qosh, og'iz, ko'z harakatlari ma'no beradi)
export const FACE_KEYS = [
  'browInnerUp', 'browDownLeft', 'browDownRight', 'browOuterUpLeft', 'browOuterUpRight',
  'eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'mouthSmileLeft', 'mouthSmileRight',
  'mouthFrownLeft', 'mouthFrownRight', 'mouthPucker', 'cheekPuff',
]
export const F = Object.fromEntries(FACE_KEYS.map((k, i) => [k, i]))

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]

const r4 = (v) => Math.round(v * 10000) / 10000 + 0

function toPts(landmarks, aspect, indices = null) {
  const src = indices ? indices.map((i) => landmarks[i]) : landmarks
  return src.map((p) => [r4(p.x * aspect), r4(p.y), r4((p.z || 0) * aspect)])
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

/** Aniqlangan qo'llarni pozadagi bilaklarga yaqinligiga qarab chap/o'ngga ajratadi. */
export function assignHands(hands, pose) {
  const out = { lh: null, rh: null }
  if (!hands.length) return out
  if (pose) {
    const lw = pose[P.LWR]
    const rw = pose[P.RWR]
    if (hands.length === 1) {
      const h = hands[0].pts
      out[dist2(h[0], lw) <= dist2(h[0], rw) ? 'lh' : 'rh'] = h
    } else {
      const [a, b] = hands
      const costAB = dist2(a.pts[0], lw) + dist2(b.pts[0], rw)
      const costBA = dist2(b.pts[0], lw) + dist2(a.pts[0], rw)
      if (costAB <= costBA) { out.lh = a.pts; out.rh = b.pts } else { out.lh = b.pts; out.rh = a.pts }
    }
    return out
  }
  // Poza yo'q bo'lsa: MediaPipe qo'l yorlig'i ko'zgu tasvir uchun berilgan, shuning uchun teskari
  for (const h of hands) {
    const key = h.label === 'Left' ? 'rh' : 'lh'
    if (!out[key]) out[key] = h.pts
  }
  return out
}

/** Bosh burilishini (Euler XYZ, radian) yuz transformatsiya matritsasidan hisoblash. */
export function headEulerFromMatrix(data) {
  if (!data || data.length < 16) return null
  // ustun bo'yicha (column-major) 4x4; masshtabni olib tashlaymiz
  const sx = Math.hypot(data[0], data[1], data[2]) || 1
  const sy = Math.hypot(data[4], data[5], data[6]) || 1
  const sz = Math.hypot(data[8], data[9], data[10]) || 1
  const m11 = data[0] / sx, m12 = data[4] / sy, m13 = data[8] / sz
  const m22 = data[5] / sy, m23 = data[9] / sz, m33 = data[10] / sz
  const m32 = data[6] / sy
  const y = Math.asin(Math.max(-1, Math.min(1, m13)))
  let x, z
  if (Math.abs(m13) < 0.9999999) {
    x = Math.atan2(-m23, m33)
    z = Math.atan2(-m12, m11)
  } else {
    x = Math.atan2(m32, m22)
    z = 0
  }
  return [r4(x), r4(y), r4(z)]
}

/** MediaPipe natijalaridan bitta kadr yaratadi. */
export function buildFrame({ handResult, poseResult, faceResult, aspect, t }) {
  const pose = poseResult?.landmarks?.[0] ? toPts(poseResult.landmarks[0], aspect, POSE_IDX) : null
  const hands = (handResult?.landmarks || []).map((lm, i) => ({
    pts: toPts(lm, aspect),
    label: handResult.handedness?.[i]?.[0]?.categoryName || handResult.handednesses?.[i]?.[0]?.categoryName,
  }))
  const { lh, rh } = assignHands(hands, pose)

  let face = null
  let head = null
  const bs = faceResult?.faceBlendshapes?.[0]?.categories
  if (bs) {
    const map = Object.fromEntries(bs.map((c) => [c.categoryName, c.score]))
    face = FACE_KEYS.map((k) => r4(map[k] ?? 0))
  }
  const mat = faceResult?.facialTransformationMatrixes?.[0]?.data
  if (mat) head = headEulerFromMatrix(mat)

  return { t: Math.round(t), pose, lh, rh, face, head }
}

export const hasHands = (f) => !!(f && (f.lh || f.rh))

/** Boshidagi va oxiridagi qo'lsiz kadrlarni olib tashlash. */
export function trimInactive(frames) {
  let a = 0
  let b = frames.length - 1
  while (a <= b && !hasHands(frames[a])) a++
  while (b >= a && !hasHands(frames[b])) b--
  return a > b ? [] : frames.slice(a, b + 1)
}

/** Kadrlar bo'yicha haqiqiy FPS. */
export function measureFps(frames) {
  if (frames.length < 2) return 30
  const dt = frames[frames.length - 1].t - frames[0].t
  if (!dt) return 30
  return Math.max(5, Math.min(60, ((frames.length - 1) * 1000) / dt))
}
