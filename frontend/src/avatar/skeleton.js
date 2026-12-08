// Professional 3D inson avatari (interpreter.glb) uchun anatomik kinematika,
// qo'l/barmoq burchaklarini ajratish, gavda tozaligi va ikki qo'l to'qnashuvini bartaraf etish.
//
// Koordinatalar tizimi (MENA_M_1_Busi / interpreter.glb bilan 1:1 mos):
//   Yelkalar markazi -> (0, SHOULDER_Y, 0), yelka kengligi -> SW metr
//   +X - tomoshabinga nisbatan o'ngga (avatarning chap tomoni), +Y - yuqoriga, +Z - tomoshabin tomonga.
import { P, trimInactive } from '../lib/landmarks.js'

export const SHOULDER_Y = 1.457
export const SW = 0.335
export const UPPER_ARM_LEN = 0.252
export const FOREARM_LEN = 0.26
export const TARGET_FPS = 30

const POSE_Z_SCALE = 0.42
const TARGET_PALM = 0.086
const SIGN_WRIST_Z = 0.255 // Kostyum ko'kragidan aniq oldinda — qo'llar har doim ravshan ko'rinadi
const CHEST_CLEAR_Z = 0.205 // Ko'krak sirtidan minimal xavfsiz chuqurlik
const HEAD_CLEAR_R = 0.145 // Bosh va iyak sohasidan minimal xavfsiz masofa

const FINGER_KEYS = ['index', 'middle', 'ring', 'pinky']
const FINGER_CHAINS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]

// ------------------------------------------------------------ vektor va matematik yordamchilar
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const len3 = (a) => Math.hypot(a[0], a[1], a[2])
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const norm = (a) => {
  const l = len3(a)
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const lerp = (a, b, t) => a + (b - a) * t
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const slerpDir = (a, b, t) => {
  const d = clamp(dot(a, b), -1, 1)
  if (d > 0.9995) return norm(lerp3(a, b, t))
  if (d < -0.995) {
    // 180° ga yaqin burilishda barqaror o'tish
    const ortho = Math.abs(a[1]) < 0.9 ? norm(cross(a, [0, 1, 0])) : norm(cross(a, [1, 0, 0]))
    const ang = Math.PI * t
    return norm(add(mul(a, Math.cos(ang)), mul(ortho, Math.sin(ang))))
  }
  const theta = Math.acos(d)
  const sinT = Math.sin(theta)
  const w0 = Math.sin((1 - t) * theta) / sinT
  const w1 = Math.sin(t * theta) / sinT
  return norm(add(mul(a, w0), mul(b, w1)))
}
export const smoothstep = (t) => t * t * (3 - 2 * t)
const smootherstep = (t) => t * t * t * (t * (t * 6 - 15) + 10)

function normalizeWordKey(word) {
  return String(word || '')
    .toLowerCase()
    .replace(/[ʻ’‘`´]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function makeFingerRig(curl = 0.2, spread = 0) {
  return { curl, spread }
}

function makeThumbRig(curl = 0.18, abduct = 0.45, oppose = 0.18) {
  return { curl, abduct, oppose }
}

function cloneRig(rig) {
  if (!rig) return null
  return {
    wrist: [...rig.wrist],
    palmDir: [...rig.palmDir],
    palmNormal: [...rig.palmNormal],
    fingers: {
      thumb: { ...rig.fingers.thumb },
      index: { ...rig.fingers.index },
      middle: { ...rig.fingers.middle },
      ring: { ...rig.fingers.ring },
      pinky: { ...rig.fingers.pinky },
    },
  }
}

function orthonormalizeRig(rig) {
  const pd = norm(rig.palmDir)
  let pn = sub(rig.palmNormal, mul(pd, dot(rig.palmNormal, pd)))
  if (len3(pn) < 1e-4) {
    pn = Math.abs(pd[2]) < 0.9 ? cross(pd, [0, 0, 1]) : cross(pd, [0, 1, 0])
  }
  rig.palmDir = pd
  rig.palmNormal = norm(pn)
  return rig
}

// ------------------------------------------------------------ dam olish holati (rest pose)
// Bo'shashgan qo'l nuqtalari shabloni (orqaga moslik va testlar uchun ham saqlanadi)
const HAND_TEMPLATE = (() => {
  const pts = [[0, 0, 0]]
  pts.push([0.024, 0.028, 0.012], [0.04, 0.052, 0.022], [0.048, 0.072, 0.028], [0.052, 0.09, 0.032])
  const fingers = [
    { x: 0.026, base: 0.086, l: [0.04, 0.024, 0.018] },
    { x: 0.008, base: 0.09, l: [0.044, 0.027, 0.019] },
    { x: -0.01, base: 0.086, l: [0.041, 0.025, 0.018] },
    { x: -0.027, base: 0.078, l: [0.032, 0.02, 0.016] },
  ]
  for (const f of fingers) {
    let y = f.base
    let z = 0
    pts.push([f.x, y, z])
    const curl = [0.24, 0.36, 0.3]
    let ang = 0
    for (let i = 0; i < 3; i++) {
      ang += curl[i]
      y += f.l[i] * Math.cos(ang)
      z += f.l[i] * Math.sin(ang)
      pts.push([f.x * (1 + 0.02 * (i + 1)), y, z])
    }
  }
  return pts
})()

/** Tirsak va bilak asosida bo'shashgan tabiiy qo'l nuqtalarini yaratadi. side: 'l' | 'r' */
export function restHand(elbow, wrist, side) {
  const dir = norm(sub(wrist, elbow))
  let thumb = [0, 0.35, 0.94]
  thumb = norm(sub(thumb, mul(dir, dot(thumb, dir))))
  let palm = norm(cross(dir, thumb))
  if ((side === 'l' && palm[0] > 0) || (side === 'r' && palm[0] < 0)) palm = mul(palm, -1)
  return HAND_TEMPLATE.map(([x, y, z]) => add(wrist, add(mul(thumb, x), add(mul(dir, y), mul(palm, z)))))
}

/** Dam olish holatidagi anatomik qo'l rigi (qo'llar bel/qorin oldida tabiiy va ko'rinib turadi). */
export function restHandRig(wrist, side) {
  const inward = side === 'l' ? -1 : 1
  return orthonormalizeRig({
    wrist: [...wrist],
    // Kaftlar pastga va yengil oldinga bo'shashgan (tabiiy tik turgan tarjimon holati)
    palmDir: norm([inward * 0.14, -0.93, 0.34]),
    palmNormal: norm([inward * 0.88, -0.12, -0.46]),
    fingers: {
      thumb: makeThumbRig(0.26, 0.18, 0.3),
      index: makeFingerRig(0.22, 0.02),
      middle: makeFingerRig(0.26, 0.0),
      ring: makeFingerRig(0.31, 0.0),
      pinky: makeFingerRig(0.36, -0.02),
    },
  })
}

export function restFrame() {
  const pose = [
    [0, 1.615, 0.06], // burun / bosh
    [SW / 2, SHOULDER_Y, -0.001], // chap yelka (+X, tomoshabinga o'ngda)
    [-SW / 2, SHOULDER_Y, -0.001], // o'ng yelka (-X, tomoshabinga chapda)
    [0.245, 1.21, 0.025], // chap tirsak
    [-0.245, 1.21, 0.025], // o'ng tirsak
    [0.195, 1.055, 0.165], // chap bilak (ekran ichida tabiiy va bo'shashgan holat)
    [-0.195, 1.055, 0.165], // o'ng bilak
    [0.11, 0.99, -0.02],
    [-0.11, 0.99, -0.02],
  ]
  return {
    pose,
    lh: restHand(pose[P.LEL], pose[P.LWR], 'l'),
    rh: restHand(pose[P.REL], pose[P.RWR], 'r'),
    lhRig: restHandRig(pose[P.LWR], 'l'),
    rhRig: restHandRig(pose[P.RWR], 'r'),
    face: null,
    head: null,
    lhRest: true,
    rhRest: true,
  }
}

// ------------------------------------------------------------ statistik yordamchilar
function percentile(arr, q = 0.5) {
  if (!arr.length) return 0
  const s = [...arr].sort((a, b) => a - b)
  const idx = clamp(Math.floor((s.length - 1) * q), 0, s.length - 1)
  return s[idx]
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
  return { cx: percentile(cx, 0.5), cy: percentile(cy, 0.5), cz: percentile(cz, 0.5), w: percentile(w, 0.5) }
}

function computeClipPalmRaw(frames) {
  const rawPalms = []
  for (const f of frames) {
    for (const h of [f.lh, f.rh]) {
      if (!h || h.length < 21) continue
      const r = Math.max(dist2(h[9], h[0]), dist2(h[5], h[0]), dist2(h[17], h[0]))
      if (r > 1e-3) rawPalms.push(r)
    }
  }
  if (!rawPalms.length) return 0.095
  return Math.max(0.03, percentile(rawPalms, 0.8))
}

function isFlatHand(h) {
  const z0 = h[0][2] || 0
  for (let i = 1; i < h.length; i++) {
    if (Math.abs((h[i][2] || 0) - z0) > 1.5e-3) return false
  }
  return true
}

// ------------------------------------------------------------ 21 nuqtadan anatomik qo'l rigini ajratish
/**
 * MediaPipe / DWPose / UzbOI 21 nuqtali qo'l kadridan:
 *  - aniq 3D kaft yo'nalishi (palmDir, palmNormal),
 *  - har bir barmoqning bukilish (curl) va yoyilish (spread) darajasi,
 *  - bosh barmoqning ochilish/qarshilanish (abduct, oppose, curl) holatini hisoblaydi.
 */
function extractHandRig(rawHand, wristPos, handScale, clipPalmRaw, side) {
  if (!rawHand || rawHand.length < 21) return null
  const w0 = rawHand[0]
  const flat = isFlatHand(rawHand)

  // Avatar fazosidagi qo'l nuqtalari (X o'ngga, Y yuqoriga, Z tomoshabinga)
  const pts = rawHand.map((p) => [
    wristPos[0] + (p[0] - w0[0]) * handScale,
    wristPos[1] - (p[1] - w0[1]) * handScale,
    wristPos[2] - (p[2] - w0[2]) * handScale,
  ])

  const palmRaw = Math.max(dist2(rawHand[9], w0), dist2(rawHand[5], w0), dist2(rawHand[17], w0), 1e-4)
  const ref = Math.max(palmRaw, clipPalmRaw * 0.55)

  // 1) 4 ta barmoq bukilishi (curl) va yoyilishi (spread)
  const fingers = {}
  const extTips = []
  for (let fi = 0; fi < 4; fi++) {
    const [mcp, pip, dip, tip] = FINGER_CHAINS[fi]
    const dMcp = flat ? dist2(rawHand[mcp], w0) : dist3(rawHand[mcp], w0)
    const dPip = flat ? dist2(rawHand[pip], w0) : dist3(rawHand[pip], w0)
    const dTip = flat ? dist2(rawHand[tip], w0) : dist3(rawHand[tip], w0)

    const baseLen = Math.max(dMcp, ref * 0.65)
    const rTip = dTip / baseLen
    const rPip = dPip / baseLen

    const v1 = norm([rawHand[pip][0] - rawHand[mcp][0], rawHand[pip][1] - rawHand[mcp][1], flat ? 0 : rawHand[pip][2] - rawHand[mcp][2]])
    const v2 = norm([rawHand[tip][0] - rawHand[pip][0], rawHand[tip][1] - rawHand[pip][1], flat ? 0 : rawHand[tip][2] - rawHand[pip][2]])
    const straight = dot(v1, v2)

    // UzSLR-50 va make_hand kadrlarida ochiq va bukilgan barmoqni aniq farqlash
    const cDist = clamp((1.78 - rTip) / 0.82, 0, 1)
    const cFold = dTip < dPip * 0.98 ? clamp((1.12 - dTip / Math.max(dPip, 1e-4)) * 2.2 + 0.55, 0, 1) : 0
    const cAlign = clamp((0.82 - straight) / 1.35, 0, 1)
    let curl = clamp(Math.max(cDist, cFold, cAlign * 0.88), 0, 1)
    // Yengil shovqinni tozalash (to'liq ochiq barmoq tekis va aniq ko'rinsin)
    if (curl < 0.11 && rTip > 1.65 && rPip > 1.2) curl = 0.03
    if (curl > 0.84) curl = clamp(curl * 1.05, 0, 1)

    fingers[FINGER_KEYS[fi]] = makeFingerRig(curl, 0)
    extTips.push({ tip: rawHand[tip], mcp: rawHand[mcp], curl })
  }

  // Qo'shni ochiq barmoqlar orasidagi yoyilish (spread)
  const fanRest = [0.16, 0.04, -0.05, -0.15]
  const palmAxis2 = norm([rawHand[9][0] - w0[0], rawHand[9][1] - w0[1], 0])
  const radAxis2 = norm([rawHand[5][0] - rawHand[17][0], rawHand[5][1] - rawHand[17][1], 0])
  for (let fi = 0; fi < 4; fi++) {
    const f = fingers[FINGER_KEYS[fi]]
    if (f.curl > 0.65) {
      f.spread = 0
      continue
    }
    const v = [extTips[fi].tip[0] - extTips[fi].mcp[0], extTips[fi].tip[1] - extTips[fi].mcp[1], 0]
    const vl = len3(v)
    if (vl > ref * 0.25) {
      const u = mul(v, 1 / vl)
      const lat = dot(u, radAxis2)
      const fwd = Math.max(0.25, dot(u, palmAxis2))
      const ang = Math.atan2(lat, fwd)
      f.spread = clamp((ang - fanRest[fi]) * 1.8 * (1 - f.curl), -0.65, 0.85)
    }
  }

  // 2) Bosh barmoq (thumb): ochilish, bukilish va kaft ustiga qarshilanish (oppose)
  const dThumbW = (flat ? dist2(rawHand[4], w0) : dist3(rawHand[4], w0)) / ref
  const dThumbIdxMcp = (flat ? dist2(rawHand[4], rawHand[5]) : dist3(rawHand[4], rawHand[5])) / ref
  const dThumbIdxTip = (flat ? dist2(rawHand[4], rawHand[8]) : dist3(rawHand[4], rawHand[8])) / ref
  const avgFourCurl = (fingers.index.curl + fingers.middle.curl + fingers.ring.curl + fingers.pinky.curl) * 0.25

  const pinch =
    fingers.index.curl > 0.18 && fingers.index.curl < 0.78
      ? clamp((0.55 - dThumbIdxTip) / 0.34, 0, 1)
      : 0
  const thumbOpen = clamp((dThumbIdxMcp - 0.34) / 0.44, 0, 1) * clamp((dThumbW - 0.86) / 0.38, 0, 1)
  const thumbCurl = clamp((1 - thumbOpen) * 0.58 + pinch * 0.32, 0.04, 0.82)
  const thumbAbduct = clamp(thumbOpen * 0.95 - pinch * 0.35, 0.05, 1.0)
  // Mushtda bosh barmoq bukilgan barmoqlar ustidan tabiiy o'tadi (ichiga kirib ketmaydi)
  const thumbOppose = clamp((1 - thumbOpen) * (0.45 + 0.42 * avgFourCurl) + pinch * 0.55, 0.04, 0.95)
  fingers.thumb = makeThumbRig(thumbCurl, thumbAbduct, thumbOppose)

  // 3) Kaft 3D yo'nalishi (palmDir va palmNormal)
  const vMid = sub(pts[9], pts[0])
  const vIdx = sub(pts[5], pts[0])
  const vPnk = sub(pts[17], pts[0])
  let palmDir = add(mul(vMid, 0.56), add(mul(vIdx, 0.22), mul(vPnk, 0.22)))
  const palmLen3 = len3(palmDir)
  if (palmLen3 < 1e-4) {
    palmDir = [0, 1, 0]
  } else {
    palmDir = mul(palmDir, 1 / palmLen3)
  }

  // Agar 2D kadrda kaft kamera tomonga kuchli qisqargan bo'lsa (foreshortening), oldinga (+Z) yo'naltiramiz
  const lenRatio = palmRaw / Math.max(clipPalmRaw, 1e-3)
  if (flat && lenRatio < 0.62) {
    const fwdZ = Math.sqrt(Math.max(0, 1 - (lenRatio / 0.62) ** 2)) * 0.72
    palmDir = norm([palmDir[0] * (1 - 0.35 * fwdZ), palmDir[1] * (1 - 0.35 * fwdZ), fwdZ])
  }

  // Kaft normali (kaft ichki yuzasidan tashqariga)
  let palmNormal
  if (!flat) {
    // Haqiqiy 3D MediaPipe kadrida (veb-kamera yozuvlari) bevosita vektor ko'paytma
    const n3 = side === 'r' ? cross(vIdx, vPnk) : cross(vPnk, vIdx)
    palmNormal = len3(n3) > 1e-6 ? norm(n3) : [0, 0, 1]
  } else {
    // 2D dataset kadrlarida (z=0): 2D chiralitet + kaft kengligining yonlama qisqarishi asosida 3D normal
    const crossZ =
      side === 'r'
        ? vIdx[0] * vPnk[1] - vIdx[1] * vPnk[0]
        : vPnk[0] * vIdx[1] - vPnk[1] * vIdx[0]
    const zSign = crossZ >= 0 ? 1 : -1

    // Kaft yon tomonga burilganda (5..17 kengligi qisqarganda) normal markazga (±X) tomon buriladi
    const width2d = dist2(rawHand[5], rawHand[17])
    const widthRatio = width2d / Math.max(clipPalmRaw * 0.78, 1e-3)
    const sideWeight = clamp((0.72 - widthRatio) / 0.44, 0, 1)
    const inwardX = side === 'r' ? 1 : -1

    palmNormal = norm([
      inwardX * (0.18 + 0.78 * sideWeight),
      0.06,
      zSign * (1 - 0.62 * sideWeight),
    ])

    // Anatomik teskari bilak tekshiruvi:
    // Agar qo'l gorizontal ko'krak bo'ylab yo'nalgan bo'lsa va 2D data bosh barmoqni pastga (-Y) qilib
    // teskari bergan bo'lsa (build_uzsl_seed.py dagi Y-pastga xatosi), kaftni tabiiy ichkariga buramiz
    const radVec = norm(sub(pts[5], pts[17]))
    if (Math.abs(palmDir[0]) > 0.62 && radVec[1] < -0.5) {
      palmNormal = norm([inwardX * 0.35, 0.12, -0.92])
    }
  }

  return orthonormalizeRig({
    wrist: [...wristPos],
    palmDir,
    palmNormal,
    fingers,
  })
}

// ------------------------------------------------------------ Asosiy o'zbek imo-ishoralari uchun aniq 3D orientatsiya
// build_uzsl_seed.py dagi 2D sintetik (z=0) kadrlarda Y o'qi pastga bo'lgani uchun
// ayrim so'zlarda (Yaxshi, Yomon, Men, Ism, Rahmat, Nima va b.) 3D kaft burilishi va barmoq
// yo'nalishi tekislanib yoki teskari bo'lib qolgan. Quyidagi qatlam faqat 2D (z=0) kadrlarga
// to'g'ri 3D fazoviy chuqurlik va anatomik yo'nalish beradi (jonli kamera yozuvlariga tegmaydi!).
function applyCoreSignRefinement(rig, side, wordKey, tNorm, isFlatInput) {
  if (!rig || !wordKey || !isFlatInput) return rig

  const setOpen = (f, curl = 0.05, spread = 0.1) => {
    for (const k of FINGER_KEYS) {
      f[k].curl = curl
      f[k].spread = spread * (k === 'index' ? 1 : k === 'middle' ? 0.3 : k === 'ring' ? -0.3 : -1)
    }
  }
  const setFist = (f) => {
    for (const k of FINGER_KEYS) {
      f[k].curl = 0.94
      f[k].spread = 0
    }
  }

  const s = Math.sin(Math.PI * tNorm)

  if (wordKey === 'yaxshi' && side === 'r') {
    // Bosh barmoq aniq YUQORIGA (+Y) ko'tarilgan tabiiy "Zo'r / Yaxshi" ishorasi
    rig.wrist = [-0.115, 1.29 + 0.045 * Math.min(1, tNorm * 1.8), 0.28]
    rig.palmDir = norm([0.86, 0.02, 0.5])
    // RightHand da palmDir (+X,+Z) va palmNormal (-Z,+X) bo'lganda bosh barmoq (+Y) tik yuqoriga qaraydi!
    rig.palmNormal = norm([0.48, -0.02, -0.88])
    setFist(rig.fingers)
    rig.fingers.thumb = makeThumbRig(0.03, 1.0, 0.0)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'yomon' && side === 'r') {
    // Bosh barmoq aniq PASTGA (-Y) qaratilgan "Yomon" ishorasi
    rig.wrist = [-0.11, 1.32 - 0.05 * Math.min(1, tNorm * 1.8), 0.28]
    rig.palmDir = norm([0.82, -0.14, 0.56])
    rig.palmNormal = norm([-0.45, 0.05, 0.89])
    setFist(rig.fingers)
    rig.fingers.thumb = makeThumbRig(0.06, 0.96, 0.02)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'men' && side === 'r') {
    // Ko'rsatkich barmoq aniq o'z ko'kragiga ishora qiladi, boshqa barmoqlar yig'ilgan
    rig.wrist = [-0.075 + 0.025 * s, 1.31, 0.275 - 0.03 * s]
    rig.palmDir = norm([0.52, 0.06, -0.85])
    rig.palmNormal = norm([-0.82, -0.15, -0.55])
    setFist(rig.fingers)
    rig.fingers.index = makeFingerRig(0.06, 0.05)
    rig.fingers.thumb = makeThumbRig(0.45, 0.25, 0.65)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'siz' && side === 'r') {
    // Ko'rsatkich barmoq suhbatdosh (tomoshabin +Z) tomonga aniq yo'naltirilgan
    rig.wrist = [-0.11, 1.31, 0.26 + 0.06 * Math.min(1, tNorm * 1.7)]
    rig.palmDir = norm([0.14, 0.08, 0.98])
    rig.palmNormal = norm([0.92, -0.18, -0.34])
    setFist(rig.fingers)
    rig.fingers.index = makeFingerRig(0.04, 0.02)
    rig.fingers.thumb = makeThumbRig(0.48, 0.22, 0.68)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'rahmat' && side === 'r') {
    // Ochiq tekis kaft iyak ostidan suhbatdosh tomonga oldinga-pastga ravon uzatiladi
    const p = smootherstep(tNorm)
    rig.wrist = [-0.05 - 0.03 * p, 1.44 - 0.13 * p, 0.225 + 0.145 * p]
    rig.palmDir = norm([0.34 - 0.22 * p, 0.72 - 0.68 * p, 0.6 + 0.42 * p])
    rig.palmNormal = norm([0.15 - 0.1 * p, 0.48 + 0.38 * p, -0.86 + 0.55 * p])
    setOpen(rig.fingers, 0.04, 0.06)
    rig.fingers.thumb = makeThumbRig(0.08, 0.55, 0.12)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'kechirasiz' && side === 'r') {
    // Ochiq kaft ko'krak ustida mayin doira chizadi (kaft ko'krakka qaragan)
    const ang = 2 * Math.PI * tNorm
    rig.wrist = [-0.04 + 0.035 * Math.cos(ang), 1.31 + 0.035 * Math.sin(ang), 0.235]
    rig.palmDir = norm([0.62, 0.76, -0.18])
    rig.palmNormal = norm([0.2, -0.1, -0.97])
    setOpen(rig.fingers, 0.08, 0.08)
    rig.fingers.thumb = makeThumbRig(0.14, 0.45, 0.18)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'ism') {
    // Ikki qo'lning ko'rsatkich va o'rta barmoqlari ko'krak oldida aniq qatlamlarda tegib-ko'tariladi
    // Chap qo'l pastki/orqa tayanch qatlamda, o'ng qo'l yuqori/oldi qatlamda — HECH QACHON yopishib ketmaydi!
    const tap = Math.abs(Math.sin(2 * Math.PI * tNorm))
    if (side === 'l') {
      rig.wrist = [0.145, 1.255, 0.245]
      rig.palmDir = norm([-0.82, 0.18, 0.54])
      rig.palmNormal = norm([-0.42, 0.12, -0.9])
      setFist(rig.fingers)
      rig.fingers.index = makeFingerRig(0.05, 0.05)
      rig.fingers.middle = makeFingerRig(0.05, -0.02)
      rig.fingers.thumb = makeThumbRig(0.5, 0.2, 0.72)
    } else {
      rig.wrist = [-0.14, 1.295 + 0.032 * tap, 0.305]
      rig.palmDir = norm([0.82, -0.08 - 0.08 * (1 - tap), 0.56])
      rig.palmNormal = norm([0.42, -0.15, -0.89])
      setFist(rig.fingers)
      rig.fingers.index = makeFingerRig(0.05, 0.05)
      rig.fingers.middle = makeFingerRig(0.05, -0.02)
      rig.fingers.thumb = makeThumbRig(0.5, 0.2, 0.72)
    }
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'nima') {
    // Ikki ochiq kaft yuqoriga qaragan holda ikki yonga ravon ochiladi (savol ishorasi)
    const wave = 0.055 * Math.sin(2 * Math.PI * tNorm)
    if (side === 'r') {
      rig.wrist = [-0.185 - wave, 1.255, 0.275]
      rig.palmDir = norm([-0.24, 0.22, 0.94])
      rig.palmNormal = norm([0.28, 0.88, 0.38])
    } else {
      rig.wrist = [0.185 + wave, 1.255, 0.275]
      rig.palmDir = norm([0.24, 0.22, 0.94])
      rig.palmNormal = norm([-0.28, 0.88, 0.38])
    }
    setOpen(rig.fingers, 0.14, 0.52)
    rig.fingers.thumb = makeThumbRig(0.1, 0.78, 0.08)
    return orthonormalizeRig(rig)
  }

  if (wordKey === "do'st" || wordKey === 'dost') {
    // Ikki qo'l ko'krak oldida ustma-ust do'stona yaqinlashadi (toza Z qatlam bilan)
    const bob = 0.024 * Math.sin(4 * Math.PI * tNorm)
    if (side === 'l') {
      rig.wrist = [0.12, 1.25 + bob, 0.245]
      rig.palmDir = norm([-0.86, 0.14, 0.48])
      rig.palmNormal = norm([-0.15, 0.78, -0.6])
    } else {
      rig.wrist = [-0.11, 1.285 + bob, 0.305]
      rig.palmDir = norm([0.86, -0.06, 0.5])
      rig.palmNormal = norm([0.15, -0.78, -0.6])
    }
    for (const k of FINGER_KEYS) {
      rig.fingers[k].curl = 0.52
      rig.fingers[k].spread = 0.05
    }
    rig.fingers.thumb = makeThumbRig(0.32, 0.45, 0.35)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'ish') {
    // Ikki musht: o'ng musht chap musht ustida aniq ritmik harakatlanadi
    const hit = Math.abs(Math.sin(3 * Math.PI * tNorm))
    if (side === 'l') {
      rig.wrist = [0.115, 1.225, 0.255]
      rig.palmDir = norm([-0.82, 0.1, 0.56])
      rig.palmNormal = norm([-0.18, -0.82, -0.54])
    } else {
      rig.wrist = [-0.105, 1.285 + 0.055 * hit, 0.31]
      rig.palmDir = norm([0.82, -0.08, 0.56])
      rig.palmNormal = norm([0.18, -0.82, -0.54])
    }
    setFist(rig.fingers)
    rig.fingers.thumb = makeThumbRig(0.42, 0.35, 0.65)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'bugun') {
    // Ikki kaft ko'krak oldida pastga qaratilib yumshoq bosiladi
    const dip = 0.04 * Math.sin(2 * Math.PI * tNorm)
    if (side === 'r') {
      rig.wrist = [-0.155, 1.25 - dip, 0.275]
      rig.palmDir = norm([0.28, -0.1, 0.95])
      rig.palmNormal = norm([0.15, -0.96, -0.22])
    } else {
      rig.wrist = [0.155, 1.25 - dip, 0.275]
      rig.palmDir = norm([-0.28, -0.1, 0.95])
      rig.palmNormal = norm([-0.15, -0.96, -0.22])
    }
    setOpen(rig.fingers, 0.14, 0.15)
    rig.fingers.thumb = makeThumbRig(0.14, 0.55, 0.15)
    return orthonormalizeRig(rig)
  }

  if (wordKey === "og'riq") {
    // Ikki ko'rsatkich barmoq bir-biriga qarab qisqa tebranadi (toza masofa bilan)
    const vib = 0.022 * Math.sin(6 * Math.PI * tNorm)
    if (side === 'r') {
      rig.wrist = [-0.145 + vib, 1.29, 0.295]
      rig.palmDir = norm([0.92, 0.06, 0.38])
      rig.palmNormal = norm([0.35, -0.15, -0.92])
    } else {
      rig.wrist = [0.145 - vib, 1.29, 0.255]
      rig.palmDir = norm([-0.92, 0.06, 0.38])
      rig.palmNormal = norm([-0.35, -0.15, -0.92])
    }
    setFist(rig.fingers)
    rig.fingers.index = makeFingerRig(0.05, 0.04)
    rig.fingers.thumb = makeThumbRig(0.48, 0.25, 0.68)
    return orthonormalizeRig(rig)
  }

  if (wordKey === 'shifokor') {
    // O'ng qo'l barmoqlari chap bilak oldida tomir urishini tekshiradi
    const pulse = 0.018 * Math.sin(4 * Math.PI * tNorm)
    if (side === 'l') {
      rig.wrist = [0.09, 1.24, 0.245]
      rig.palmDir = norm([-0.75, 0.15, 0.64])
      rig.palmNormal = norm([0.1, 0.85, 0.52])
      setOpen(rig.fingers, 0.28, 0.1)
      rig.fingers.thumb = makeThumbRig(0.2, 0.45, 0.2)
    } else {
      rig.wrist = [-0.075, 1.285 + pulse, 0.305]
      rig.palmDir = norm([0.78, -0.22, 0.58])
      rig.palmNormal = norm([0.15, -0.88, -0.45])
      setFist(rig.fingers)
      rig.fingers.index = makeFingerRig(0.18, 0.05)
      rig.fingers.middle = makeFingerRig(0.18, -0.02)
      rig.fingers.thumb = makeThumbRig(0.45, 0.22, 0.65)
    }
    return orthonormalizeRig(rig)
  }

  return rig
}

// ------------------------------------------------------------ 2-suyakli analitik qo'l IK
export function solveArmIK(shoulder, wrist, elbowHint, side) {
  const sw = sub(wrist, shoulder)
  const d = len3(sw)
  const maxReach = UPPER_ARM_LEN + FOREARM_LEN - 0.008
  const minReach = 0.11

  let clampedWrist = wrist
  if (d >= maxReach) {
    const dir = norm(sw)
    clampedWrist = add(shoulder, mul(dir, maxReach))
    return { elbow: add(shoulder, mul(dir, UPPER_ARM_LEN)), wrist: clampedWrist }
  }

  const dc = Math.max(d, minReach)
  const forwardDir = norm(sw)
  const cosA = clamp((UPPER_ARM_LEN ** 2 + dc ** 2 - FOREARM_LEN ** 2) / (2 * UPPER_ARM_LEN * dc), -0.98, 0.98)
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))

  // Tabiiy tirsak bukilish tekisligi: pastga va tashqariga, gavdaga kirib ketmaydi
  const outwardX = side === 'l' ? 0.52 : -0.52
  let pole = elbowHint
    ? add(mul(sub(elbowHint, shoulder), 0.45), [outwardX * 0.42, -0.58, 0.06])
    : [outwardX, -0.78, 0.08]

  pole = sub(pole, mul(forwardDir, dot(pole, forwardDir)))
  if (len3(pole) < 1e-4) pole = [outwardX, -0.75, 0.08]
  pole = norm(pole)

  const elbow = add(
    shoulder,
    add(mul(forwardDir, UPPER_ARM_LEN * cosA), mul(pole, UPPER_ARM_LEN * sinA)),
  )

  // Tirsak gavda/kostyum ichiga kirmasligi uchun minimal yon masofa
  const minSideX = 0.185
  if (elbow[1] > 1.0 && elbow[1] < 1.46 && Math.abs(elbow[0]) < minSideX) {
    elbow[0] = (side === 'l' ? 1 : -1) * minSideX
  }
  elbow[2] = Math.max(elbow[2], -0.02)
  return { elbow, wrist: clampedWrist }
}

// ------------------------------------------------------------ Gavda tozaligi va ikki qo'l to'qnashuvini bartaraf etish
/** Qo'lning 3 ta asosiy hajm nuqtasi (bilak, kaft markazi, barmoqlar zonasi). */
function handControlPoints(rig) {
  const avgCurl =
    (rig.fingers.index.curl + rig.fingers.middle.curl + rig.fingers.ring.curl + rig.fingers.pinky.curl) * 0.25
  const reachTip = 0.155 - 0.055 * avgCurl
  const palmCenter = add(rig.wrist, mul(rig.palmDir, 0.082))
  const fingerCenter = add(rig.wrist, mul(rig.palmDir, reachTip))
  return [rig.wrist, palmCenter, fingerCenter]
}

/** Qo'l kostyum ko'kragi yoki yuz/iyak ichiga kirib ketmasligini kafolatlaydi. */
function enforceRigBodyClearance(rig, shoulderMid) {
  if (!rig) return rig
  const pts = handControlPoints(rig)
  const headCenter = [shoulderMid[0], shoulderMid[1] + 0.16, shoulderMid[2] + 0.055]
  let pushZ = 0

  for (const pt of pts) {
    const dx = Math.abs(pt[0] - shoulderMid[0])
    // Ko'krak / gavda sohasi
    if (dx < 0.21 && pt[1] > 0.92 && pt[1] < 1.49) {
      const chestSurface = CHEST_CLEAR_Z * Math.sqrt(Math.max(0.2, 1 - (dx / 0.23) ** 2))
      if (pt[2] < chestSurface) pushZ = Math.max(pushZ, chestSurface - pt[2])
    }
    // Bosh / iyak sohasi
    const dHead = dist3(pt, headCenter)
    if (dHead < HEAD_CLEAR_R) {
      const neededZ = headCenter[2] + Math.sqrt(Math.max(0, HEAD_CLEAR_R ** 2 - (pt[0] - headCenter[0]) ** 2 - (pt[1] - headCenter[1]) ** 2))
      if (pt[2] < neededZ) pushZ = Math.max(pushZ, neededZ - pt[2])
    }
  }

  if (pushZ > 0) {
    rig.wrist[2] += pushZ
  }
  // Bilak maksimal yetish masofasidan ham chiqib ketmasin
  rig.wrist[2] = clamp(rig.wrist[2], 0.14, 0.42)
  return rig
}

function minRigDistance(lRig, rRig) {
  const lp = handControlPoints(lRig)
  const rp = handControlPoints(rRig)
  let minD = Infinity
  for (let i = 0; i < lp.length; i++) {
    for (let j = 0; j < rp.length; j++) {
      const d = dist3(lp[i], rp[j])
      if (d < minD) minD = d
    }
  }
  return minD
}

/**
 * Ikki qo'lli imo-ishoralarda (Ism, Kitob, Yordam, Assalomu alaykum, Oila, Mehribon, Ish, Do'st...)
 * chap va o'ng qo'lning 3D hajmlari (bilak, kaft va barmoqlar) bir-biriga yopishib yoki kirib
 * ketmasligini ta'minlaydi.
 */
function separateHandRigs(lRig, rRig, shoulderMid) {
  const MIN_HAND_DIST = 0.068 // Ikki qo'l markazlari orasida kamida 6.8 sm (sirtlar orasida toza havo oralig'i!)
  const outL = cloneRig(lRig)
  const outR = cloneRig(rRig)

  const lp = handControlPoints(outL)
  const rp = handControlPoints(outR)
  const lMinX = Math.min(...lp.map((p) => p[0]))
  const rMaxX = Math.max(...rp.map((p) => p[0]))
  const lMinY = Math.min(...lp.map((p) => p[1]))
  const lMaxY = Math.max(...lp.map((p) => p[1]))
  const rMinY = Math.min(...rp.map((p) => p[1]))
  const rMaxY = Math.max(...rp.map((p) => p[1]))

  // Avatar fazosida chap qo'l +X, o'ng qo'l -X tomonda.
  // rMaxX > lMinX bo'lsa -> qo'llar gorizontal (X) o'qda kesishgan!
  const xOverlap = rMaxX - lMinX
  const yOverlap = Math.min(lMaxY, rMaxY) - Math.max(lMinY, rMinY)

  // 1) Ustma-ust kesishgan qo'llar: dominant o'ng qo'lni oldingi (+Z) qatlamga silliq chiqaramiz
  const crossWeight =
    smoothstep(clamp((xOverlap + 0.025) / 0.065, 0, 1)) *
    smoothstep(clamp((yOverlap + 0.04) / 0.08, 0, 1))
  if (crossWeight > 0) {
    const maxLZ = Math.max(...lp.map((p) => p[2]))
    const minRZ = Math.min(...rp.map((p) => p[2]))
    const targetZGap = 0.056 // Oldingi va orqa qo'l o'rtasida aniq 5.6 sm chuqurlik qatlami
    const needZ = (maxLZ + targetZGap - minRZ) * crossWeight
    if (needZ > 0) {
      outR.wrist[2] += needZ * 0.78
      outL.wrist[2] -= needZ * 0.22
    }
  }

  // 2) Qolgan yaqinlashuvlar (yonma-yon uchrashgan Kitob, Uy, Oila va h.k.):
  for (let iter = 0; iter < 10 && minRigDistance(outL, outR) < MIN_HAND_DIST; iter++) {
    if (xOverlap > 0.005) {
      // Kesishgan -> Z chuqurligi bo'yicha ajratamiz
      outR.wrist[2] += 0.008
      outL.wrist[2] -= 0.0025
    } else {
      // Yonma-yon -> X bo'yicha muloyim oraliq + nozik Z farqi
      outL.wrist[0] += 0.006
      outR.wrist[0] -= 0.006
      outR.wrist[2] += 0.002
    }
  }

  enforceRigBodyClearance(outL, shoulderMid)
  enforceRigBodyClearance(outR, shoulderMid)
  // Agar gavdadan surish natijasida yana yaqinlashsa, faqat o'ng qo'lni oldinga olamiz
  for (let iter = 0; iter < 8 && minRigDistance(outL, outR) < MIN_HAND_DIST; iter++) {
    outR.wrist[2] += 0.009
  }
  return { lRig: outL, rRig: outR }
}

// ------------------------------------------------------------ Rig asosida 21 nuqtali qo'l koordinatalari (testlar va tekshiruv uchun)
function rigToPoints(rig, side) {
  const pd = rig.palmDir
  const pn = rig.palmNormal
  // O'ng qo'lda cross(pd, pn) = bosh barmoq (+radial), chap qo'lda -cross(pd, pn) = bosh barmoq (+radial)
  const rad = side === 'r' ? norm(cross(pd, pn)) : norm(cross(pn, pd))
  const toW = (rx, py, pz) =>
    add(rig.wrist, add(mul(rad, rx), add(mul(pd, py), mul(pn, pz))))

  const pts = [rig.wrist.slice()]
  // Bosh barmoq
  const th = rig.fingers.thumb
  const thLat = 0.022 + 0.03 * th.abduct - 0.024 * th.oppose
  const thFwd = 0.032 + 0.056 * (1 - 0.35 * th.curl)
  const thPal = 0.012 + 0.028 * th.oppose
  for (let j = 1; j <= 4; j++) {
    const k = j / 4
    pts.push(toW(thLat * k, thFwd * k, thPal * k))
  }

  // 4 barmoq
  const fingerDefs = [
    { key: 'index', x: 0.028, base: 0.086, l: [0.04, 0.025, 0.019] },
    { key: 'middle', x: 0.009, base: 0.09, l: [0.044, 0.028, 0.02] },
    { key: 'ring', x: -0.01, base: 0.086, l: [0.041, 0.026, 0.019] },
    { key: 'pinky', x: -0.028, base: 0.078, l: [0.033, 0.02, 0.017] },
  ]
  for (const fd of fingerDefs) {
    const f = rig.fingers[fd.key]
    let y = fd.base
    let z = 0
    let x = fd.x
    pts.push(toW(x, y, z))
    const flexAngles = [0.06 + f.curl * 1.42, 0.08 + f.curl * 1.65, 0.05 + f.curl * 1.05]
    let ang = 0
    for (let i = 0; i < 3; i++) {
      ang += flexAngles[i]
      y += fd.l[i] * Math.cos(ang)
      z += fd.l[i] * Math.sin(ang)
      x += fd.l[i] * Math.sin(f.spread * 0.25)
      pts.push(toW(x, y, z))
    }
  }
  return pts
}

// ------------------------------------------------------------ Interpolyatsiya va silliqlash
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

function interpolateRigGaps(list, maxGap) {
  const idx = []
  list.forEach((v, i) => v && idx.push(i))
  for (let k = 0; k < idx.length - 1; k++) {
    const a = idx[k]
    const b = idx[k + 1]
    const gap = b - a - 1
    if (gap > 0 && gap <= maxGap) {
      for (let j = 1; j <= gap; j++) {
        list[a + j] = lerpHandRig(list[a], list[b], j / (gap + 1))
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
    let wSum = 0
    for (let k = -radius; k <= radius; k++) {
      const q = list[i + k]
      if (!q) continue
      const w = radius + 1 - Math.abs(k) // uchburchak Gaussian-simon og'irlik
      for (let j = 0; j < pts.length; j++) {
        out[j][0] += q[j][0] * w
        out[j][1] += q[j][1] * w
        out[j][2] += q[j][2] * w
      }
      wSum += w
    }
    return out.map((p) => mul(p, 1 / wSum))
  })
}

function smoothRigs(list, radius = 2) {
  if (list.length < 3) return list
  return list.map((rig, i) => {
    if (!rig) return null
    const wrist = [0, 0, 0]
    const palmDir = [0, 0, 0]
    const palmNormal = [0, 0, 0]
    const thumb = { curl: 0, abduct: 0, oppose: 0 }
    const fAcc = Object.fromEntries(FINGER_KEYS.map((k) => [k, { curl: 0, spread: 0 }]))
    let wSum = 0

    for (let k = -radius; k <= radius; k++) {
      const q = list[i + k]
      if (!q) continue
      const w = radius + 1 - Math.abs(k)
      for (let c = 0; c < 3; c++) {
        wrist[c] += q.wrist[c] * w
        palmDir[c] += q.palmDir[c] * w
        palmNormal[c] += q.palmNormal[c] * w
      }
      thumb.curl += q.fingers.thumb.curl * w
      thumb.abduct += q.fingers.thumb.abduct * w
      thumb.oppose += q.fingers.thumb.oppose * w
      for (const fk of FINGER_KEYS) {
        fAcc[fk].curl += q.fingers[fk].curl * w
        fAcc[fk].spread += q.fingers[fk].spread * w
      }
      wSum += w
    }

    return orthonormalizeRig({
      wrist: mul(wrist, 1 / wSum),
      palmDir: norm(palmDir),
      palmNormal: norm(palmNormal),
      fingers: {
        thumb: makeThumbRig(thumb.curl / wSum, thumb.abduct / wSum, thumb.oppose / wSum),
        index: makeFingerRig(fAcc.index.curl / wSum, fAcc.index.spread / wSum),
        middle: makeFingerRig(fAcc.middle.curl / wSum, fAcc.middle.spread / wSum),
        ring: makeFingerRig(fAcc.ring.curl / wSum, fAcc.ring.spread / wSum),
        pinky: makeFingerRig(fAcc.pinky.curl / wSum, fAcc.pinky.spread / wSum),
      },
    })
  })
}

export function lerpHandRig(a, b, t) {
  if (!a || !b) return cloneRig(t < 0.5 ? a : b)
  const rig = {
    wrist: lerp3(a.wrist, b.wrist, t),
    palmDir: slerpDir(a.palmDir, b.palmDir, t),
    palmNormal: slerpDir(a.palmNormal, b.palmNormal, t),
    fingers: {
      thumb: makeThumbRig(
        lerp(a.fingers.thumb.curl, b.fingers.thumb.curl, t),
        lerp(a.fingers.thumb.abduct, b.fingers.thumb.abduct, t),
        lerp(a.fingers.thumb.oppose, b.fingers.thumb.oppose, t),
      ),
      index: makeFingerRig(
        lerp(a.fingers.index.curl, b.fingers.index.curl, t),
        lerp(a.fingers.index.spread, b.fingers.index.spread, t),
      ),
      middle: makeFingerRig(
        lerp(a.fingers.middle.curl, b.fingers.middle.curl, t),
        lerp(a.fingers.middle.spread, b.fingers.middle.spread, t),
      ),
      ring: makeFingerRig(
        lerp(a.fingers.ring.curl, b.fingers.ring.curl, t),
        lerp(a.fingers.ring.spread, b.fingers.ring.spread, t),
      ),
      pinky: makeFingerRig(
        lerp(a.fingers.pinky.curl, b.fingers.pinky.curl, t),
        lerp(a.fingers.pinky.spread, b.fingers.pinky.spread, t),
      ),
    },
  }
  return orthonormalizeRig(rig)
}

/**
 * Yozib olingan imo-ishora kadrlarini real 3D inson avatari (interpreter.glb)
 * uchun silliq, anatomik va to'qnashuvsiz kadrlar ketma-ketligiga aylantiradi.
 * @returns {{frames: object[], fps: number}}
 */
export function prepareClip(rawFrames, fps = 30, word = '') {
  const frames = trimInactive(rawFrames)
  if (!frames.length) return { frames: [], fps }

  const wordKey = normalizeWordKey(word)
  const ref = reference(frames)
  const s = SW / ref.w
  const clipPalmRaw = computeClipPalmRaw(frames)
  const handScale = clamp(TARGET_PALM / clipPalmRaw, s * 0.68, s * 1.65)
  const toA = ([x, y, z], zScale = POSE_Z_SCALE) => [
    (x - ref.cx) * s,
    SHOULDER_Y - (y - ref.cy) * s,
    -(z - ref.cz) * s * zScale,
  ]

  const poses = frames.map((f) => (f.pose ? f.pose.map((p) => toA(p)) : null))
  interpolateGaps(poses, 15)
  fillNearest(poses)
  const rest = restFrame()
  for (let i = 0; i < poses.length; i++) if (!poses[i]) poses[i] = rest.pose.map((p) => [...p])

  const n = frames.length
  const mapHandRig = (h, i, wristIdx, side) => {
    if (!h || h.length < 21) return null
    const w = h[0]
    const wx = clamp((w[0] - ref.cx) * s, -0.42, 0.42)
    const wy = clamp(SHOULDER_Y - (w[1] - ref.cy) * s, 0.96, 1.68)
    const poseWz = poses[i][wristIdx][2]
    const wz = Math.max(poseWz, SIGN_WRIST_Z)
    const flat = isFlatHand(h)
    const rig = extractHandRig(h, [wx, wy, wz], handScale, clipPalmRaw, side)
    const tNorm = n > 1 ? i / (n - 1) : 0.5
    return applyCoreSignRefinement(rig, side, wordKey, tNorm, flat)
  }

  const lRigs = frames.map((f, i) => mapHandRig(f.lh, i, P.LWR, 'l'))
  const rRigs = frames.map((f, i) => mapHandRig(f.rh, i, P.RWR, 'r'))
  interpolateRigGaps(lRigs, 12)
  interpolateRigGaps(rRigs, 12)

  // Gavda tozaligi va ikki qo'l to'qnashuvini oldini olish (silliqlashdan oldin)
  for (let i = 0; i < n; i++) {
    const shMid = lerp3(poses[i][P.LSH], poses[i][P.RSH], 0.5)
    if (lRigs[i]) enforceRigBodyClearance(lRigs[i], shMid)
    if (rRigs[i]) enforceRigBodyClearance(rRigs[i], shMid)
    if (lRigs[i] && rRigs[i]) {
      const sep = separateHandRigs(lRigs[i], rRigs[i], shMid)
      lRigs[i] = sep.lRig
      rRigs[i] = sep.rRig
    }
  }

  const sPoses = smoothPoints(poses, 2)
  const sLRigs = smoothRigs(lRigs, 2)
  const sRRigs = smoothRigs(rRigs, 2)

  const out = frames.map((f, i) => {
    const pose = sPoses[i].map((p) => [...p])
    // Yelkalarni avatar anatomiyasiga barqaror bog'laymiz
    pose[P.LSH] = [SW / 2, SHOULDER_Y, -0.001]
    pose[P.RSH] = [-SW / 2, SHOULDER_Y, -0.001]
    const shMid = [0, SHOULDER_Y, -0.001]

    const lhRest = !sLRigs[i]
    const rhRest = !sRRigs[i]
    let lRig = lhRest ? restHandRig(rest.pose[P.LWR], 'l') : cloneRig(sLRigs[i])
    let rRig = rhRest ? restHandRig(rest.pose[P.RWR], 'r') : cloneRig(sRRigs[i])

    if (!lhRest) enforceRigBodyClearance(lRig, shMid)
    if (!rhRest) enforceRigBodyClearance(rRig, shMid)

    // Silliqlashdan keyin ham ikki faol qo'l yopishib qolmasligini yakuniy kafolatlash
    if (!lhRest && !rhRest) {
      const sep = separateHandRigs(lRig, rRig, shMid)
      lRig = sep.lRig
      rRig = sep.rRig
    }

    // 2-suyakli analitik IK: bilak yetish masofasini saqlab, tabiiy tirsak holatini topamiz
    const lIK = solveArmIK(pose[P.LSH], lRig.wrist, lhRest ? rest.pose[P.LEL] : sPoses[i][P.LEL], 'l')
    lRig.wrist = lIK.wrist
    pose[P.LEL] = lIK.elbow
    pose[P.LWR] = [...lIK.wrist]

    const rIK = solveArmIK(pose[P.RSH], rRig.wrist, rhRest ? rest.pose[P.REL] : sPoses[i][P.REL], 'r')
    rRig.wrist = rIK.wrist
    pose[P.REL] = rIK.elbow
    pose[P.RWR] = [...rIK.wrist]

    return {
      pose,
      lh: rigToPoints(lRig, 'l'),
      rh: rigToPoints(rRig, 'r'),
      lhRig: lRig,
      rhRig: rRig,
      lhRest,
      rhRest,
      face: f.face || null,
      head: f.head || null,
    }
  })

  return { frames: resampleFrames(out, fps, TARGET_FPS), fps: TARGET_FPS }
}

// ------------------------------------------------------------ Kadrlararo silliq interpolyatsiya
const lerpArr = (a, b, t) => (a && b ? a.map((v, i) => lerp(v, b[i], t)) : t < 0.5 ? a : b)

export function lerpFrame(a, b, t) {
  if (!a || !b) return a || b || restFrame()
  const pose = a.pose.map((p, i) => lerp3(p, b.pose[i], t))
  const shMid = lerp3(pose[P.LSH], pose[P.RSH], 0.5)

  let lRig = lerpHandRig(a.lhRig || restHandRig(a.pose[P.LWR], 'l'), b.lhRig || restHandRig(b.pose[P.LWR], 'l'), t)
  let rRig = lerpHandRig(a.rhRig || restHandRig(a.pose[P.RWR], 'r'), b.rhRig || restHandRig(b.pose[P.RWR], 'r'), t)

  enforceRigBodyClearance(lRig, shMid)
  enforceRigBodyClearance(rRig, shMid)
  if (!a.lhRest || !b.lhRest || !a.rhRest || !b.rhRest) {
    const sep = separateHandRigs(lRig, rRig, shMid)
    lRig = sep.lRig
    rRig = sep.rRig
  }

  const lIK = solveArmIK(pose[P.LSH], lRig.wrist, pose[P.LEL], 'l')
  lRig.wrist = lIK.wrist
  pose[P.LEL] = lIK.elbow
  pose[P.LWR] = [...lIK.wrist]

  const rIK = solveArmIK(pose[P.RSH], rRig.wrist, pose[P.REL], 'r')
  rRig.wrist = rIK.wrist
  pose[P.REL] = rIK.elbow
  pose[P.RWR] = [...rIK.wrist]

  return {
    pose,
    lh: rigToPoints(lRig, 'l'),
    rh: rigToPoints(rRig, 'r'),
    lhRig: lRig,
    rhRig: rRig,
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
 * Bir nechta imo-ishorani silliq (C2 smootherstep) o'tishlar bilan bitta vaqt chizig'iga birlashtiradi.
 * @param {{word: string, frames: object[], kind?: string}[]} clips
 */
export function buildTimeline(clips, { transition = 12, letterTransition = 7, restHold = 8 } = {}) {
  const rest = restFrame()
  const frames = []
  const segments = []
  const pushTransition = (from, to, n) => {
    for (let i = 1; i <= n; i++) {
      frames.push({ ...lerpFrame(from, to, smootherstep(i / (n + 1))), seg: -1 })
    }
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
