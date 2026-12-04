// MediaPipe Tasks Vision orqali qo'l, tana va yuzni real vaqtda aniqlash.
// Modellar avval lokal (public/mediapipe) dan, bo'lmasa CDN'dan yuklanadi.
import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import { MEDIAPIPE } from '../config'
import { buildFrame } from './landmarks'

async function isLocalAvailable(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' })
    const type = res.headers.get('content-type') || ''
    return res.ok && !type.includes('text/html')
  } catch {
    return false
  }
}

async function resolve(entry) {
  return (await isLocalAvailable(entry.local)) ? entry.local : entry.cdn
}

async function create(Klass, vision, modelPath, options) {
  try {
    return await Klass.createFromOptions(vision, {
      baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
      runningMode: 'VIDEO',
      ...options,
    })
  } catch (e) {
    console.warn('GPU ishlamadi, CPU ga o‘tilmoqda', e)
    return Klass.createFromOptions(vision, {
      baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
      runningMode: 'VIDEO',
      ...options,
    })
  }
}

let shared = null

/**
 * Holistik detektor (qo'l + tana + yuz). Bitta nusxa butun ilova uchun ishlatiladi.
 * @returns {Promise<HolisticDetector>}
 */
export function getDetector(onProgress) {
  if (!shared) {
    shared = HolisticDetector.create(onProgress).catch((e) => {
      shared = null
      throw e
    })
  }
  return shared
}

export class HolisticDetector {
  static async create(onProgress = () => {}) {
    onProgress('WASM yuklanmoqda…')
    const wasmLocal = await isLocalAvailable(`${MEDIAPIPE.wasm.local}/vision_wasm_internal.js`)
    const vision = await FilesetResolver.forVisionTasks(wasmLocal ? MEDIAPIPE.wasm.local : MEDIAPIPE.wasm.cdn)
    const [handPath, posePath, facePath] = await Promise.all([
      resolve(MEDIAPIPE.hand), resolve(MEDIAPIPE.pose), resolve(MEDIAPIPE.face),
    ])
    onProgress('Qo‘l modeli yuklanmoqda…')
    const hand = await create(HandLandmarker, vision, handPath, {
      numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    })
    onProgress('Tana modeli yuklanmoqda…')
    const pose = await create(PoseLandmarker, vision, posePath, { numPoses: 1 })
    onProgress('Yuz ifodasi modeli yuklanmoqda…')
    const face = await create(FaceLandmarker, vision, facePath, {
      numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    })
    onProgress('Tayyor')
    return new HolisticDetector(hand, pose, face)
  }

  constructor(hand, pose, face) {
    this.hand = hand
    this.pose = pose
    this.face = face
    this.lastTs = -1
    this.frameNo = 0
    this.lastFace = null
  }

  /**
   * Video kadrini tahlil qiladi.
   * @returns {{frame: object, raw: {hand, pose, face}} | null}
   */
  detect(video, nowMs) {
    if (!video.videoWidth || video.readyState < 2) return null
    let ts = Math.round(nowMs)
    if (ts <= this.lastTs) ts = this.lastTs + 1
    this.lastTs = ts
    const aspect = video.videoWidth / video.videoHeight
    const handResult = this.hand.detectForVideo(video, ts)
    const poseResult = this.pose.detectForVideo(video, ts)
    // Yuz ifodasi har 2-kadrda hisoblanadi (tezlik uchun)
    if (this.frameNo++ % 2 === 0 || !this.lastFace) this.lastFace = this.face.detectForVideo(video, ts)
    const faceResult = this.lastFace
    const frame = buildFrame({ handResult, poseResult, faceResult, aspect, t: nowMs })
    return { frame, raw: { hand: handResult, pose: poseResult, face: faceResult }, aspect }
  }
}
