// Imo-ishora vaqt chizig'ini ijro etish: boshlash, to'xtatish, davom ettirish, qayta boshlash, tezlik.
import { lerpFrame, restFrame } from './skeleton'

export class TimelinePlayer {
  constructor() {
    this.timeline = null
    this.pos = 0 // kadr indeksi (kasr)
    this.playing = false
    this.speed = 1
    this.loop = false
    this.listeners = new Set()
    this._lastEmit = 0
    this._rest = restFrame()
  }

  subscribe(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  emit(force = false) {
    const now = performance.now()
    if (!force && now - this._lastEmit < 80) return
    this._lastEmit = now
    const st = this.state()
    this.listeners.forEach((fn) => fn(st))
  }

  state() {
    const tl = this.timeline
    const total = tl ? tl.frames.length - 1 : 0
    const idx = tl ? Math.min(Math.floor(this.pos), total) : 0
    const seg = tl ? tl.frames[idx]?.seg ?? -1 : -1
    let current = seg
    if (tl && seg < 0) {
      // o'tish paytida keyingi so'zni ko'rsatamiz
      const next = tl.segments.find((s) => s.start > idx)
      current = next ? -1 : -1
    }
    return {
      loaded: !!tl,
      playing: this.playing,
      progress: total ? this.pos / total : 0,
      position: this.pos,
      total,
      segment: current,
      speed: this.speed,
      ended: !!tl && this.pos >= total,
      durationSec: tl ? total / tl.fps : 0,
    }
  }

  load(timeline, autoplay = true) {
    this.timeline = timeline
    this.pos = 0
    this.playing = autoplay
    this.emit(true)
  }

  unload() {
    this.timeline = null
    this.playing = false
    this.pos = 0
    this.emit(true)
  }

  play() {
    if (!this.timeline) return
    if (this.pos >= this.timeline.frames.length - 1) this.pos = 0
    this.playing = true
    this.emit(true)
  }

  pause() {
    this.playing = false
    this.emit(true)
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  restart() {
    if (!this.timeline) return
    this.pos = 0
    this.playing = true
    this.emit(true)
  }

  seek(fraction) {
    if (!this.timeline) return
    this.pos = Math.max(0, Math.min(1, fraction)) * (this.timeline.frames.length - 1)
    this.emit(true)
  }

  seekSegment(index) {
    const seg = this.timeline?.segments.find((s) => s.index === index)
    if (seg) {
      this.pos = Math.max(0, seg.start - 6)
      this.playing = true
      this.emit(true)
    }
  }

  setSpeed(s) {
    this.speed = s
    this.emit(true)
  }

  /** Har bir render kadrida chaqiriladi. @returns kadr yoki null (dam olish holati) */
  tick(dt) {
    const tl = this.timeline
    if (!tl || !tl.frames?.length) return null
    const last = tl.frames.length - 1
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0)
    if (this.playing && safeDt > 0) {
      this.pos = Math.max(0, this.pos + safeDt * tl.fps * this.speed)
      if (this.pos >= last) {
        if (this.loop) this.pos = 0
        else {
          this.pos = last
          this.playing = false
          this.emit(true)
        }
      }
      this.emit()
    }
    const clampedPos = Math.max(0, Math.min(this.pos, last))
    const lo = Math.floor(clampedPos)
    const hi = Math.min(lo + 1, last)
    return lerpFrame(tl.frames[lo], tl.frames[hi], clampedPos - lo)
  }

  get rest() {
    return this._rest
  }
}
