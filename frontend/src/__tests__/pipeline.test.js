import { describe, expect, it } from 'vitest'
import { buildTimeline, prepareClip, restFrame } from '../avatar/skeleton'
import { TimelinePlayer } from '../avatar/TimelinePlayer'
import { assignHands, buildFrame, headEulerFromMatrix, trimInactive } from '../lib/landmarks'
import { SignSegmenter } from '../lib/segmenter'

function fakePose() {
  return [
    [0.66, 0.3, 0], [0.8, 0.45, 0], [0.52, 0.45, 0],
    [0.85, 0.6, 0], [0.47, 0.6, 0], [0.83, 0.75, 0], [0.49, 0.75, 0],
    [0.76, 0.88, 0], [0.56, 0.88, 0],
  ]
}

function fakeHand(cx, cy) {
  return Array.from({ length: 21 }, (_, i) => [cx + i * 0.004, cy - i * 0.004, 0])
}

describe('Landmarks va Segmenter', () => {
  it('assignHands bilakka yaqinlik bo‘yicha o‘ng va chap qo‘lni ajratadi', () => {
    const pose = fakePose()
    const hands = [
      { pts: fakeHand(0.49, 0.74), label: 'Left' },
      { pts: fakeHand(0.83, 0.74), label: 'Right' },
    ]
    const res = assignHands(hands, pose)
    expect(res.rh[0][0]).toBeCloseTo(0.49, 2)
    expect(res.lh[0][0]).toBeCloseTo(0.83, 2)
  })

  it('headEulerFromMatrix birlik matritsada [0,0,0] qaytaradi', () => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    expect(headEulerFromMatrix(identity)).toEqual([0, 0, 0])
  })

  it('SignSegmenter harakat va pauzadan bitta segment ajratadi', () => {
    const segments = []
    const seg = new SignSegmenter({
      minFrames: 5,
      handLossFrames: 4,
      onSegment: (frames) => segments.push(frames),
    })
    for (let i = 0; i < 12; i++) {
      seg.push({ t: i * 33, pose: fakePose(), lh: null, rh: fakeHand(0.5 + i * 0.02, 0.6 - i * 0.02) })
    }
    for (let i = 0; i < 5; i++) {
      seg.push({ t: (12 + i) * 33, pose: fakePose(), lh: null, rh: null })
    }
    expect(segments.length).toBe(1)
    expect(segments[0].length).toBeGreaterThanOrEqual(10)
  })

  it('buildFrame va trimInactive qo‘lsiz kadrlarni qirqadi', () => {
    const f0 = buildFrame({ handResult: null, poseResult: null, faceResult: null, aspect: 1.33, t: 0 })
    const f1 = { ...f0, rh: fakeHand(0.5, 0.5) }
    expect(trimInactive([f0, f1, f0]).length).toBe(1)
  })
})

describe('3D Avatar Skeleton va TimelinePlayer', () => {
  it('prepareClip va buildTimeline uzluksiz vaqt chizig‘ini yaratadi', () => {
    const raw = Array.from({ length: 15 }, (_, i) => ({
      t: i * 33,
      pose: fakePose(),
      lh: null,
      rh: fakeHand(0.5 + i * 0.01, 0.55),
      face: new Array(14).fill(0.1),
      head: [0.05, -0.05, 0],
    }))
    const clip = prepareClip(raw, 30)
    expect(clip.frames.length).toBeGreaterThan(10)
    const tl = buildTimeline([{ word: 'Salom', frames: clip.frames }])
    expect(tl.segments.length).toBe(1)
    expect(tl.segments[0].word).toBe('Salom')

    const player = new TimelinePlayer()
    expect(player.rest.pose.length).toBe(restFrame().pose.length)
    player.load(tl, true)
    const f = player.tick(0.5)
    expect(f.pose.length).toBe(9)
    expect(f.rh.length).toBe(21)
  })

  it('prepareClip ikki qo‘lli ustma-ust kadrlarda qo‘llarning yopishib ketishini va gavdaga kirishini bartaraf etadi', () => {
    const raw = Array.from({ length: 12 }, (_, i) => ({
      t: i * 33,
      pose: fakePose(),
      lh: fakeHand(0.66, 0.52),
      rh: fakeHand(0.66, 0.52), // bir xil 2D nuqtada (z=0)
      face: null,
      head: null,
    }))
    const clip = prepareClip(raw, 30)
    for (const fr of clip.frames) {
      // Gavdadan oldinda turishi kerak
      expect(fr.rh[0][2]).toBeGreaterThanOrEqual(0.16)
      expect(fr.lh[0][2]).toBeGreaterThanOrEqual(0.15)
      // Ikki qo'l bo'g'imlari ustma-ust tushib qolmasligi kerak
      let minDist = Infinity
      for (const a of fr.lh) {
        for (const b of fr.rh) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
          if (d < minDist) minDist = d
        }
      }
      expect(minDist).toBeGreaterThanOrEqual(0.025)
    }
  })

  it('prepareClip anatomik qo‘l rigi (palmDir, palmNormal, barmoq bukilishi) va Yaxshi bosh barmog‘ini to‘g‘ri yo‘naltiradi', () => {
    const raw = Array.from({ length: 12 }, (_, i) => ({
      t: i * 33,
      pose: fakePose(),
      lh: null,
      rh: fakeHand(0.52, 0.45),
      face: null,
      head: null,
    }))
    const clip = prepareClip(raw, 30, 'Yaxshi')
    const mid = clip.frames[Math.floor(clip.frames.length / 2)]
    const { palmDir, palmNormal, fingers } = mid.rhRig
    // Orthonormal kaft bazisi
    expect(Math.hypot(...palmDir)).toBeCloseTo(1, 3)
    expect(Math.hypot(...palmNormal)).toBeCloseTo(1, 3)
    const dp = palmDir[0] * palmNormal[0] + palmDir[1] * palmNormal[1] + palmDir[2] * palmNormal[2]
    expect(Math.abs(dp)).toBeLessThan(0.01)
    // O'ng qo'l bosh barmoq yo'nalishi (palmDir x palmNormal) yuqoriga (+Y) qaragan bo'lishi kerak
    const thumbY = palmDir[2] * palmNormal[0] - palmDir[0] * palmNormal[2]
    expect(thumbY).toBeGreaterThan(0.85)
    expect(fingers.thumb.curl).toBeLessThan(0.15)
    expect(fingers.index.curl).toBeGreaterThan(0.85)
  })
})
