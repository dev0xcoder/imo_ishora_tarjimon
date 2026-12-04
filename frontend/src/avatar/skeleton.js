// Avatar uchun 3D kinematika, chuqurlikni (Z) tiklash, qo'l IK va ikki qo'l to'qnashuvini oldini olish.
//
// Yozib olingan landmark kadrlari avatar fazosiga o'tkaziladi:
//   yelkalar markazi -> (0, SHOULDER_Y, 0), yelka kengligi -> SW metr,
//   X - tomoshabinga nisbatan o'ngga, Y - yuqoriga, Z - tomoshabin tomonga.
import { P, trimInactive } from '../lib/landmarks.js'

export const SHOULDER_Y = 1.4
export const SW = 0.38
export const TARGET_FPS = 30

const POSE_Z_SCALE = 0.45
const HAND_Z_SCALE = 1.0
const TARGET_PALM = 0.088 // Anatomik inson kafti uzunligi (bilakdan o'rta barmoq MCP'gacha ~8.8 sm)
const UPPER_ARM_LEN = 0.275
const FOREARM_LEN = 0.255
const SIGN_WRIST_Z = 0.195 // Imo-ishora maydonida bilak gavdadan aniq oldinda turadi
const CHEST_CLEAR_Z = 0.165 // Ko'krak sirtidan minimal xavfsiz masofa

// Barmoq zanjirlari: [mcp, pip, dip, tip]
const FINGER_CHAINS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]

// ------------------------------------------------------------ vektor yordamchilari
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
  const l = len3(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const lerp = (a, b, t) => a + (b - a) * t
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const smoothstep = (t) => t * t * (3 - 2 * t)

// ------------------------------------------------------------ dam olish holati
// Bo'shashgan tabiiy qo'l shabloni (bilak koordinatalarida):
//   x - bosh barmoq tomoni, y - barmoqlar yo'nalishi, z - kaft ichki tomoni
const HAND_TEMPLATE = (() => {
  const pts = [[0, 0, 0]]
  // Bosh barmoq: CMC, MCP, IP, uchi
  pts.push([0.024, 0.028, 0.012], [0.04, 0.052, 0.022], [0.048, 0.072, 0.028], [0.052, 0.09, 0.032])
  const fingers = [
    { x: 0.026, base: 0.088, l: [0.041, 0.025, 0.019] },
    { x: 0.008, base: 0.092, l: [0.045, 0.028, 0.02] },
    { x: -0.01, base: 0.088, l: [0.042, 0.026, 0.019] },
    { x: -0.027, base: 0.08, l: [0.033, 0.021, 0.017] },
  ]
  for (const f of fingers) {
    let y = f.base
    let z = 0
    pts.push([f.x, y, z])
    const curl = [0.22, 0.38, 0.32]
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

/** Tirsak va bilak asosida bo'shashgan tabiiy qo'lni yaratadi. side: 'l' | 'r' */
export function restHand(elbow, wrist, side) {
  const dir = norm(sub(wrist, elbow))
  let thumb = [0, 0, 1]
  thumb = norm(sub(thumb, mul(dir, dot(thumb, dir))))
  // O'ng qo'l kafti chapga (+X, gavda tomonga), chap qo'l kafti o'ngga (-X, gavda tomonga) qaraydi
  let palm = norm(cross(dir, thumb))
  if ((side === 'l' && palm[0] > 0) || (side === 'r' && palm[0] < 0)) palm = mul(palm, -1)
  return HAND_TEMPLATE.map(([x, y, z]) => add(wrist, add(mul(thumb, x), add(mul(dir, y), mul(palm, z)))))
}

export function restFrame() {
  const pose = [
    [0, 1.635, 0.05], // burun
    [SW / 2, SHOULDER_Y, 0], // chap yelka (tomoshabinga o'ngda, +X)
    [-SW / 2, SHOULDER_Y, 0], // o'ng yelka (tomoshabinga chapda, -X)
    [0.245, 1.155, 0.02], // chap tirsak
    [-0.245, 1.155, 0.02], // o'ng tirsak
    [0.225, 0.965, 0.115], // chap bilak (ekran ichida aniq ko'rinadi)
    [-0.225, 0.965, 0.115], // o'ng bilak
    [0.125, 0.92, 0],
    [-0.125, 0.92, 0],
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

/** Klip bo'yicha qo'l masshtabini barqarorlashtirish (juda katta yoki mitti qo'llar bo'lmasligi uchun). */
function computeClipHandScale(frames, bodyScale) {
  const rawPalms = []
  for (const f of frames) {
    for (const h of [f.lh, f.rh]) {
      if (!h || h.length < 21) continue
      const r = Math.max(dist2(h[9], h[0]), dist2(h[5], h[0]), dist2(h[17], h[0]))
      if (r > 1e-3) rawPalms.push(r)
    }
  }
  if (!rawPalms.length) return bodyScale
  const p80 = percentile(rawPalms, 0.8)
  if (p80 < 1e-3) return bodyScale
  return clamp(TARGET_PALM / p80, bodyScale * 0.65, bodyScale * 1.85)
}

// ------------------------------------------------------------ 3D qo'l chuqurligi va barmoq ajratish
function isFlatHand(h) {
  const z0 = h[0][2] || 0
  for (let i = 1; i < h.length; i++) {
    if (Math.abs((h[i][2] || 0) - z0) > 1.5e-3) return false
  }
  return true
}

/**
 * 21 ta nuqtali qo'lni anatomik 3D shaklga keltiradi:
 * - 2D dataset kadrlarida (z=0) kaft qiyaligi, perspektiv qisqarish va bukilgan barmoqlarning
 *   old tomonga (+Z) tabiiy chiqishini hisoblaydi (barmoqlar kaft ichiga kirib ketmaydi);
 * - Qo'shni barmoqlar bir-biriga yopishib qolmasligi uchun minimal 3D oraliqni saqlaydi.
 */
function reconstructHand3D(rawHand, wristPos, handScale, side) {
  if (!rawHand || rawHand.length < 21) return null
  const w0 = rawHand[0]
  const flat = isFlatHand(rawHand)

  // Avval barcha nuqtalarni bilakka nisbatan masshtablaymiz
  const pts = rawHand.map((p) => [
    wristPos[0] + (p[0] - w0[0]) * handScale,
    wristPos[1] - (p[1] - w0[1]) * handScale,
    wristPos[2] - (p[2] - w0[2]) * handScale * HAND_Z_SCALE,
  ])

  // Agar biror kadrda 2D proyeksiyada kaft juda kichrayib qolgan bo'lsa (perspektiva tufayli),
  // suyaklar bitta nuqtaga yig'ilib qolmasligi uchun minimal 3D shaklni tiklaymiz
  const palmLen2d = Math.max(dist2(pts[9], pts[0]), dist2(pts[5], pts[0]), dist2(pts[17], pts[0]))
  if (palmLen2d < 0.028) {
    // Juda kuchli perspektiv qisqarish: barmoqlar kamera tomonga yo'nalgan
    const boost = 0.032 / Math.max(palmLen2d, 0.008)
    for (let i = 1; i < 21; i++) {
      pts[i][0] = wristPos[0] + (pts[i][0] - wristPos[0]) * boost
      pts[i][1] = wristPos[1] + (pts[i][1] - wristPos[1]) * boost
    }
  }

  if (flat) {
    // 1) Kaftning yonlama burilishi (5..17 kengligi qisqarganda 3D burchak berish)
    const fullWidth = 0.072
    const w2d = dist2(pts[5], pts[17])
    const sideTurn = w2d < fullWidth ? Math.sqrt(Math.max(0, fullWidth * fullWidth - w2d * w2d)) * 0.52 : 0

    // Kaftning oldinga egilishi (0->9 qisqarganda)
    const d09 = dist2(pts[9], pts[0])
    const palmForward = d09 < TARGET_PALM * 0.92
      ? Math.min(0.068, Math.sqrt(Math.max(0, (TARGET_PALM * 0.92) ** 2 - d09 * d09)) * 0.82)
      : 0

    // Kaft bo'g'imlariga [5, 9, 13, 17] 3D relf beramiz (bosh barmoq tomoni biroz oldinroq)
    const mcpWeights = [
      [5, 0.45],
      [9, 0.16],
      [13, -0.16],
      [17, -0.45],
    ]
    for (const [idx, w] of mcpWeights) {
      pts[idx][2] += palmForward + sideTurn * w
    }

    // 2) To'rtta barmoq zanjiri: bukilganda kaft oldiga (+Z) chiqadi, yozilganda tabiiy yoy hosil qiladi
    const chainBoneLens = [0.04, 0.025, 0.019]
    let totalCurl = 0
    for (const [mcp, pip, dip, tip] of FINGER_CHAINS) {
      const baseD = Math.max(dist2(pts[mcp], pts[0]), 0.035)
      const tipD = dist2(pts[tip], pts[0])
      const extRatio = tipD / baseD
      // curl: 0 = to'liq ochiq, 1 = musht bo'lib bukilgan
      const curl = clamp((1.58 - extRatio) / 0.72, 0, 1)
      totalCurl += curl
      const mcpZ = pts[mcp][2]

      if (curl > 0.12) {
        // Bukilgan barmoq kaft ustiga (tomoshabin tomonga +Z) chiqadi — hech qachon kaft tekisligiga botmaydi!
        pts[pip][2] = mcpZ + 0.016 * curl + 0.004
        pts[dip][2] = mcpZ + 0.026 * curl + 0.005
        pts[tip][2] = mcpZ + 0.02 * curl + 0.004
      } else {
        // Ochiq barmoq: agar kamera tomonga yo'nalgan bo'lsa (2D uzunlik qisqa), +Z bo'yicha cho'zamiz
        const chain = [mcp, pip, dip, tip]
        for (let k = 0; k < 3; k++) {
          const a = pts[chain[k]]
          const b = pts[chain[k + 1]]
          const seg2d = dist2(a, b)
          const want = chainBoneLens[k] * 0.88
          const dz = seg2d < want ? Math.min(0.024, Math.sqrt(Math.max(0, want * want - seg2d * seg2d)) * 0.65) : 0.003
          b[2] = a[2] + dz
        }
      }
    }

    // 3) Bosh barmoq [1, 2, 3, 4]: anatomik jihatdan kaft va bukilgan barmoqlardan oldinda (+Z) turadi
    // Ochiq kaftda kaft tekisligiga yaqin, mushtda esa bukilgan barmoqlar ustida turadi
    const thumbLift = 0.006 + 0.03 * (totalCurl / 4)
    pts[1][2] = wristPos[2] + thumbLift * 0.45 + sideTurn * 0.32
    pts[2][2] = wristPos[2] + thumbLift * 0.78 + palmForward * 0.35 + sideTurn * 0.42
    pts[3][2] = wristPos[2] + thumbLift * 0.96 + palmForward * 0.45 + sideTurn * 0.42
    pts[4][2] = wristPos[2] + thumbLift * 1.05 + palmForward * 0.5 + sideTurn * 0.42
  }

  // 4) Qo'shni barmoqlar orasida minimal masofani saqlash (barmoqlar bir-biriga yopishib ketmasligi uchun)
  const rings = [
    { indices: [5, 9, 13, 17], minGap: 0.0165 },
    { indices: [6, 10, 14, 18], minGap: 0.0155 },
    { indices: [7, 11, 15, 19], minGap: 0.0145 },
    { indices: [8, 12, 16, 20], minGap: 0.014 },
  ]
  for (let pass = 0; pass < 2; pass++) {
    for (const { indices, minGap } of rings) {
      for (let i = 0; i < indices.length - 1; i++) {
        const ia = indices[i]
        const ib = indices[i + 1]
        const pa = pts[ia]
        const pb = pts[ib]
        const d = dist3(pa, pb)
        if (d < minGap) {
          let dir = d > 1e-4 ? mul(sub(pa, pb), 1 / d) : [side === 'r' ? 1 : -1, 0, 0]
          const push = (minGap - d) * 0.5
          pts[ia] = add(pa, mul(dir, push))
          pts[ib] = sub(pb, mul(dir, push))
        }
      }
    }
    // Bosh barmoq uchi (3, 4) bukilgan ko'rsatkich/o'rta barmoq ichiga kirib ketmasligi uchun
    for (const ti of [3, 4]) {
      for (const fi of [5, 6, 7, 8, 9, 10, 11]) {
        const d = dist3(pts[ti], pts[fi])
        const minThumbGap = 0.0155
        if (d < minThumbGap) {
          const pushZ = minThumbGap - d
          pts[ti][2] += pushZ * 0.85
          pts[fi][2] -= pushZ * 0.15
        }
      }
    }
  }

  return pts
}

// ------------------------------------------------------------ 2-suyakli analitik qo'l IK (yelka -> tirsak -> bilak)
/**
 * Yelka va bilak nuqtalari hamda 2D tirsak yo'nalishi asosida tabiiy 3D tirsak holatini topadi.
 * Tirsak gavda ichiga botib ketmaydi va qo'l suyaklari keskin cho'zilib/qisqarib qolmaydi.
 */
function solveArmIK(shoulder, wrist, elbowHint, side) {
  const sw = sub(wrist, shoulder)
  const d = len3(sw)
  const maxReach = UPPER_ARM_LEN + FOREARM_LEN - 0.008
  const minReach = 0.09

  if (d >= maxReach) {
    const dir = norm(sw)
    return add(shoulder, mul(dir, UPPER_ARM_LEN))
  }
  const dc = Math.max(d, minReach)
  const forwardDir = norm(sw)

  // Uchburchak kosinuslar teoremasi: yelka burchagi bo'yicha proyeksiya
  const cosA = clamp((UPPER_ARM_LEN ** 2 + dc ** 2 - FOREARM_LEN ** 2) / (2 * UPPER_ARM_LEN * dc), -0.98, 0.98)
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))

  // Tirsak bukilish tekisligi: yozilgan hint + tabiiy tashqariga/pastga yo'nalish
  const outwardX = side === 'l' ? 0.42 : -0.42
  let pole = elbowHint
    ? add(sub(elbowHint, shoulder), [outwardX * 0.22, -0.14, 0.03])
    : [outwardX, -0.55, 0.04]

  // forwardDir'ga perpendikulyar tashkil etuvchini ajratamiz
  pole = sub(pole, mul(forwardDir, dot(pole, forwardDir)))
  if (len3(pole) < 1e-4) pole = [outwardX, -0.6, 0.05]
  pole = norm(pole)

  const elbow = add(
    shoulder,
    add(mul(forwardDir, UPPER_ARM_LEN * cosA), mul(pole, UPPER_ARM_LEN * sinA)),
  )

  // Tirsak gavda sirtiga kirib ketmasin
  if (Math.abs(elbow[0]) < 0.175 && elbow[1] > 1.0 && elbow[1] < 1.42) {
    elbow[0] = (side === 'l' ? 1 : -1) * 0.18
  }
  elbow[2] = Math.max(elbow[2], -0.025)
  return elbow
}

/** Bilak va kaft ko'krak/bosh ichiga kirib ketmasligi uchun oldinga siljitish. */
function enforceBodyClearance(hand, pose) {
  if (!hand) return hand
  const shMidX = (pose[P.LSH][0] + pose[P.RSH][0]) * 0.5
  let pushZ = 0
  for (const p of hand) {
    const dx = Math.abs(p[0] - shMidX)
    // Gavda sohasi
    if (dx < 0.19 && p[1] > 0.94 && p[1] < 1.44) {
      const surfaceZ = CHEST_CLEAR_Z * Math.sqrt(Math.max(0.15, 1 - (dx / 0.21) ** 2))
      if (p[2] < surfaceZ) pushZ = Math.max(pushZ, surfaceZ - p[2])
    }
    // Bosh/iyak sohasi
    if (dx < 0.13 && p[1] >= 1.44 && p[1] < 1.76) {
      const headClearZ = 0.175
      if (p[2] < headClearZ) pushZ = Math.max(pushZ, headClearZ - p[2])
    }
  }
  if (pushZ > 0) {
    return hand.map((p) => [p[0], p[1], p[2] + pushZ])
  }
  return hand
}

// ------------------------------------------------------------ Ikki qo'l to'qnashuvini oldini olish
const COLLISION_MIDS = [[0, 5], [0, 9], [0, 17], [5, 6], [9, 10], [13, 14], [17, 18], [1, 2]]

function sampleHandSpheres(h) {
  const out = h.slice()
  for (const [a, b] of COLLISION_MIDS) {
    out.push(lerp3(h[a], h[b], 0.5))
  }
  return out
}

function minHandsDistance(lh, rh) {
  const sa = sampleHandSpheres(lh)
  const sb = sampleHandSpheres(rh)
  let minD = Infinity
  for (let i = 0; i < sa.length; i++) {
    for (let j = 0; j < sb.length; j++) {
      const d = dist3(sa[i], sb[j])
      if (d < minD) minD = d
    }
  }
  return minD
}

/**
 * Ikki qo'lli imo-ishoralarda (Kitob, Yordam, Ism, Oila, Mehribon va h.k.)
 * chap va o'ng qo'l bir-birining ichiga kirib yopishib ketmasligini ta'minlaydi.
 */
function separateTwoHands(lh, rh) {
  const TARGET_CLEARANCE = 0.03 // Bo'g'im markazlari orasida kamida 3 sm
  const LAYER_GAP = 0.024 // Ustma-ust qo'llar orasidagi chuqurlik (Z) qatlami
  let outL = lh.map((p) => [...p])
  let outR = rh.map((p) => [...p])

  const lxs = outL.map((p) => p[0])
  const rxs = outR.map((p) => p[0])
  const lys = outL.map((p) => p[1])
  const rys = outR.map((p) => p[1])
  // Avatar fazosida chap qo'l +X, o'ng qo'l -X tomonda. rMaxX > lMinX bo'lsa - qo'llar X bo'yicha kesishgan.
  const xOverlap = Math.max(...rxs) - Math.min(...lxs)
  const yOverlap = Math.min(Math.max(...lys), Math.max(...rys)) - Math.max(Math.min(...lys), Math.min(...rys))

  // 1) Ustma-ust kesishgan qo'llar (Ism, Mehribon, Yordam, Sovun...):
  //    o'ng (dominant) qo'l to'liq oldingi qatlamga, chap qo'l orqa qatlamga o'tadi -
  //    barmoqlar bir-birining orasiga kirib chalkashmaydi. Og'irlik silliq, shuning uchun sakrash bo'lmaydi.
  const wOverlap = smoothstep(clamp(xOverlap / 0.035, 0, 1)) * smoothstep(clamp((yOverlap + 0.02) / 0.04, 0, 1))
  if (wOverlap > 0) {
    const maxLZ = Math.max(...outL.map((p) => p[2]))
    const minRZ = Math.min(...outR.map((p) => p[2]))
    const needZ = (maxLZ + LAYER_GAP - minRZ) * wOverlap
    if (needZ > 0) {
      for (const p of outR) p[2] += needZ * 0.75
      for (const p of outL) p[2] -= needZ * 0.25
    }
  }

  // 2) Hali ham juda yaqin bo'lsa (yonma-yon uchrashgan: Kitob, Uy, Oila) - yengil X/Z oraliq
  for (let step = 0; step < 8 && minHandsDistance(outL, outR) < TARGET_CLEARANCE; step++) {
    if (xOverlap > 0.012) {
      for (const p of outR) p[2] += 0.005
      for (const p of outL) p[2] -= 0.0015
    } else {
      for (const p of outL) p[0] += 0.004
      for (const p of outR) p[0] -= 0.004
    }
  }

  return { lh: outL, rh: outR }
}

// ------------------------------------------------------------ interpolyatsiya va silliqlash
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
 * Yozib olingan imo-ishora kadrlarini aniq 3D avatar kadrlariga aylantiradi.
 * @returns {{frames: object[], fps: number}}
 */
export function prepareClip(rawFrames, fps = 30) {
  const frames = trimInactive(rawFrames)
  if (!frames.length) return { frames: [], fps }
  const ref = reference(frames)
  const s = SW / ref.w
  const handScale = computeClipHandScale(frames, s)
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

  const mapHand = (h, i, wristIdx, side) => {
    if (!h) return null
    const w = h[0]
    const wx = (w[0] - ref.cx) * s
    const wy = SHOULDER_Y - (w[1] - ref.cy) * s
    const poseWz = poses[i][wristIdx][2]
    // Qo'l gavda oldida aniq va toza ko'rinishi uchun tabiiy oldingi tekislikka chiqaramiz
    const wz = Math.max(poseWz, SIGN_WRIST_Z)
    return reconstructHand3D(h, [wx, wy, wz], handScale, side)
  }

  const lhs = frames.map((f, i) => mapHand(f.lh, i, P.LWR, 'l'))
  const rhs = frames.map((f, i) => mapHand(f.rh, i, P.RWR, 'r'))
  interpolateGaps(lhs, 12)
  interpolateGaps(rhs, 12)

  // Gavda tozaligi va ikki qo'l orasida masofa saqlash
  for (let i = 0; i < frames.length; i++) {
    if (lhs[i]) lhs[i] = enforceBodyClearance(lhs[i], poses[i])
    if (rhs[i]) rhs[i] = enforceBodyClearance(rhs[i], poses[i])
    if (lhs[i] && rhs[i]) {
      const sep = separateTwoHands(lhs[i], rhs[i])
      lhs[i] = enforceBodyClearance(sep.lh, poses[i])
      rhs[i] = enforceBodyClearance(sep.rh, poses[i])
    }
  }

  const sPoses = smoothPoints(poses, 2)
  const sL = smoothPoints(lhs, 1)
  const sR = smoothPoints(rhs, 1)

  const out = frames.map((f, i) => {
    const pose = sPoses[i].map((p) => [...p])
    let lh = sL[i]
    let rh = sR[i]
    const lhRest = !lh
    const rhRest = !rh

    // Faol bo'lmagan qo'l dam olish holatida pastda tartibli turadi (ishora qo'liga xalaqit bermaydi)
    if (lhRest) {
      pose[P.LEL] = [...rest.pose[P.LEL]]
      pose[P.LWR] = [...rest.pose[P.LWR]]
      lh = restHand(pose[P.LEL], pose[P.LWR], 'l')
    } else {
      pose[P.LWR] = [...lh[0]]
      pose[P.LEL] = solveArmIK(pose[P.LSH], pose[P.LWR], sPoses[i][P.LEL], 'l')
    }

    if (rhRest) {
      pose[P.REL] = [...rest.pose[P.REL]]
      pose[P.RWR] = [...rest.pose[P.RWR]]
      rh = restHand(pose[P.REL], pose[P.RWR], 'r')
    } else {
      pose[P.RWR] = [...rh[0]]
      pose[P.REL] = solveArmIK(pose[P.RSH], pose[P.RWR], sPoses[i][P.REL], 'r')
    }

    // Silliqlashdan so'ng ham ikki faol qo'l yopishib qolmasligini yakuniy tekshirish
    if (!lhRest && !rhRest) {
      const sep = separateTwoHands(lh, rh)
      lh = sep.lh
      rh = sep.rh
      pose[P.LWR] = [...lh[0]]
      pose[P.RWR] = [...rh[0]]
      pose[P.LEL] = solveArmIK(pose[P.LSH], pose[P.LWR], pose[P.LEL], 'l')
      pose[P.REL] = solveArmIK(pose[P.RSH], pose[P.RWR], pose[P.REL], 'r')
    }

    return {
      pose,
      lh,
      rh,
      lhRest,
      rhRest,
      face: f.face || null,
      head: f.head || null,
    }
  })
  return { frames: resampleFrames(out, fps, TARGET_FPS), fps: TARGET_FPS }
}

// ------------------------------------------------------------ kadrlar interpolyatsiyasi
const lerpArr = (a, b, t) => (a && b ? a.map((v, i) => lerp(v, b[i], t)) : t < 0.5 ? a : b)

export function lerpFrame(a, b, t) {
  const pose = a.pose.map((p, i) => lerp3(p, b.pose[i], t))
  let lh = a.lh.map((p, i) => lerp3(p, b.lh[i], t))
  let rh = a.rh.map((p, i) => lerp3(p, b.rh[i], t))

  // So'zlar orasidagi o'tishlarda ham qo'llar gavda yoki bir-biri ichidan o'tib ketmasin
  lh = enforceBodyClearance(lh, pose)
  rh = enforceBodyClearance(rh, pose)
  if (!a.lhRest || !b.lhRest || !a.rhRest || !b.rhRest) {
    const sep = separateTwoHands(lh, rh)
    lh = sep.lh
    rh = sep.rh
  }
  pose[P.LWR] = [...lh[0]]
  pose[P.RWR] = [...rh[0]]
  pose[P.LEL] = solveArmIK(pose[P.LSH], pose[P.LWR], pose[P.LEL], 'l')
  pose[P.REL] = solveArmIK(pose[P.RSH], pose[P.RWR], pose[P.REL], 'r')

  return {
    pose,
    lh,
    rh,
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
