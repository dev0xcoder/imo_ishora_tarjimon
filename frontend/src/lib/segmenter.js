// Uzluksiz video oqimidan alohida imo-ishoralarni ajratib olish (segmentatsiya).
//
// Imo-ishora boshlanadi: qo'l(lar) kadrda paydo bo'lganda yoki harakatsizlikdan keyin harakat boshlanganda.
// Imo-ishora tugaydi:
//   * qo'llar `handLossFrames` kadr davomida ko'rinmasa (qo'l tushirildi);
//   * harakatdan keyin `stillFrames` kadr harakatsiz turilsa (pauza);
//   * `maxFrames` ga yetsa.
// Bir xil segmentator ham tarjima, ham lug'atga namuna yozishda ishlatiladi - bu o'qitish va
// tanib olish ma'lumotlarining bir xil bo'lishini ta'minlaydi.
import { SEGMENTER_DEFAULTS } from '../config'
import { hasHands, P, trimInactive } from './landmarks'

function motionScale(frame) {
  if (frame.pose) {
    const a = frame.pose[P.LSH]
    const b = frame.pose[P.RSH]
    const w = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (w > 1e-3) return w
  }
  return 0.3
}

function keyPoints(frame) {
  const pts = []
  for (const h of [frame.lh, frame.rh]) {
    if (h) pts.push(h[0], h[8], h[4], h[12])
    else pts.push(null, null, null, null)
  }
  return pts
}

export function frameMotion(prev, cur) {
  if (!prev || !cur) return 0
  const a = keyPoints(prev)
  const b = keyPoints(cur)
  let sum = 0
  let n = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) {
      sum += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])
      n++
    } else if (a[i] || b[i]) {
      sum += 0.05 // qo'l paydo bo'lishi / yo'qolishi ham harakat
      n++
    }
  }
  return n ? sum / n / motionScale(cur) : 0
}

export class SignSegmenter {
  /**
   * @param {object} opts
   * @param {(frames: object[], info: object) => void} opts.onSegment - imo-ishora tugaganda
   * @param {(state: string, frames: object[]) => void} [opts.onState]
   */
  constructor(opts = {}) {
    this.cfg = { ...SEGMENTER_DEFAULTS, ...opts }
    this.onSegment = opts.onSegment || (() => {})
    this.onState = opts.onState || (() => {})
    this.reset()
  }

  reset() {
    this.state = 'idle' // idle | active | cooldown
    this.buffer = []
    this.pre = []
    this.miss = 0
    this.still = 0
    this.moved = 0
    this.prev = null
    this.motion = 0
    this.emitState()
  }

  setConfig(partial) {
    Object.assign(this.cfg, partial)
  }

  emitState() {
    this.onState(this.state, this.buffer)
  }

  finalize(reason) {
    const frames = trimInactive(this.buffer)
    const ok = frames.length >= this.cfg.minFrames && this.moved >= 2
    this.buffer = []
    this.miss = 0
    this.still = 0
    this.moved = 0
    this.state = reason === 'hands_lost' ? 'idle' : 'cooldown'
    this.emitState()
    if (ok) this.onSegment(frames, { reason })
  }

  /** Har bir yangi kadr uchun chaqiriladi. */
  push(frame) {
    const m = frameMotion(this.prev, frame)
    // silliqlangan harakat darajasi
    this.motion = this.motion * 0.6 + m * 0.4
    this.prev = frame
    const hands = hasHands(frame)
    const moving = this.motion > this.cfg.motionThreshold

    if (this.state === 'idle') {
      this.pre.push(frame)
      if (this.pre.length > this.cfg.preRoll) this.pre.shift()
      if (hands) {
        this.state = 'active'
        this.buffer = [...this.pre]
        this.pre = []
        this.moved = moving ? 1 : 0
        this.still = 0
        this.miss = 0
        this.emitState()
      }
      return
    }

    if (this.state === 'cooldown') {
      // Pauzadan keyin: yangi harakat boshlansa yoki qo'llar tushirilsa
      if (!hands) {
        this.miss++
        if (this.miss >= this.cfg.handLossFrames) {
          this.state = 'idle'
          this.miss = 0
          this.emitState()
        }
      } else if (moving) {
        this.state = 'active'
        this.buffer = [frame]
        this.moved = 1
        this.still = 0
        this.miss = 0
        this.emitState()
      }
      return
    }

    // active
    this.buffer.push(frame)
    if (!hands) {
      this.miss++
      if (this.miss >= this.cfg.handLossFrames) return this.finalize('hands_lost')
    } else {
      this.miss = 0
    }
    if (moving) {
      this.moved++
      this.still = 0
    } else if (hands) {
      this.still++
      if (this.moved >= 3 && this.still >= this.cfg.stillFrames) return this.finalize('pause')
    }
    if (this.buffer.length >= this.cfg.maxFrames) this.finalize('max_length')
  }

  /** Joriy (tugallanmagan) imo-ishora kadrlari - taxminiy natija uchun. */
  current() {
    return this.state === 'active' ? trimInactive(this.buffer) : []
  }
}
