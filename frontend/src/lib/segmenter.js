// Uzluksiz video oqimidan ham dinamik harakatli imo-ishoralarni, ham turg'un ushlab turilgan
// imo-ishora va daktil harflarini qo'lni tushirmasdan ravon ajratib oluvchi segmentator.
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
    if (h) pts.push(h[0], h[8], h[4], h[12], h[16], h[20])
    else pts.push(null, null, null, null, null, null)
  }
  return pts
}

/** Barmoqlar shakli o'zgarganini aniqlash (bilak joyida tursa ham harf almashganda sezadi). */
function shapeSignature(frame) {
  const h = frame?.rh || frame?.lh
  if (!h) return null
  const w = h[0]
  const palm = Math.hypot(h[9][0] - w[0], h[9][1] - w[1]) || 0.08
  return [4, 8, 12, 16, 20].map((i) => Math.hypot(h[i][0] - w[0], h[i][1] - w[1]) / palm)
}

function shapeDiff(sigA, sigB) {
  if (!sigA || !sigB) return 1
  let sum = 0
  for (let i = 0; i < sigA.length; i++) sum += Math.abs(sigA[i] - sigB[i])
  return sum / sigA.length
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
      sum += 0.05
      n++
    }
  }
  return n ? sum / n / motionScale(cur) : 0
}

export class SignSegmenter {
  constructor(opts = {}) {
    this.cfg = {
      ...SEGMENTER_DEFAULTS,
      stillFrames: 11,
      holdFrames: 13,
      ...opts,
    }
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
    this.cooldownShape = null
    this.cooldownFrames = 0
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
    const ok = frames.length >= this.cfg.minFrames
    const lastFrame = frames[frames.length - 1]
    this.cooldownShape = shapeSignature(lastFrame)
    this.cooldownFrames = 0
    this.buffer = []
    this.miss = 0
    this.still = 0
    this.moved = 0
    this.state = reason === 'hands_lost' ? 'idle' : 'cooldown'
    this.emitState()
    if (ok) this.onSegment(frames, { reason })
  }

  push(frame) {
    const m = frameMotion(this.prev, frame)
    this.motion = this.motion * 0.55 + m * 0.45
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
      this.cooldownFrames++
      if (!hands) {
        this.miss++
        if (this.miss >= this.cfg.handLossFrames) {
          this.state = 'idle'
          this.miss = 0
          this.emitState()
        }
        return
      }
      this.miss = 0
      const curSig = shapeSignature(frame)
      const changedShape = shapeDiff(this.cooldownShape, curSig) > 0.16 && this.cooldownFrames >= 6
      if (moving || changedShape) {
        this.state = 'active'
        this.buffer = [frame]
        this.moved = moving ? 1 : 0
        this.still = 0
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
      // 1) Harakatli imo-ishora tugab qisqa pauza bo'lganda
      if (this.moved >= 2 && this.still >= this.cfg.stillFrames) {
        return this.finalize('pause')
      }
      // 2) Turg'un imo-ishora yoki daktil harfi ushlab turilganda ("Yaxshi", "Men", "A", "B", sonlar)
      if (this.buffer.length >= this.cfg.holdFrames && this.still >= this.cfg.holdFrames) {
        return this.finalize('hold')
      }
    }

    if (this.buffer.length >= this.cfg.maxFrames) this.finalize('max_length')
  }

  current() {
    return this.state === 'active' ? trimInactive(this.buffer) : []
  }
}
