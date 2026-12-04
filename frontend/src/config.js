// Ilova sozlamalari
export const API_BASE = import.meta.env.VITE_API_BASE || '/api'

const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
const GCS = 'https://storage.googleapis.com/mediapipe-models'

export const MEDIAPIPE = {
  wasm: { local: '/mediapipe/wasm', cdn: CDN_WASM },
  hand: {
    local: '/mediapipe/models/hand_landmarker.task',
    cdn: `${GCS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
  },
  pose: {
    local: '/mediapipe/models/pose_landmarker_lite.task',
    cdn: `${GCS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
  },
  face: {
    local: '/mediapipe/models/face_landmarker.task',
    cdn: `${GCS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
  },
}

// Real vaqt segmentatsiyasi (bitta imo-ishorani ajratish) parametrlari
export const SEGMENTER_DEFAULTS = {
  minFrames: 8, // eng qisqa imo-ishora (kadr)
  maxFrames: 120, // eng uzun imo-ishora (~4 soniya)
  handLossFrames: 8, // qo'l shuncha kadr ko'rinmasa - imo-ishora tugadi
  stillFrames: 14, // harakatsiz shuncha kadr - imo-ishora tugadi
  motionThreshold: 0.018, // yelka kengligi birligida, kadr boshiga
  preRoll: 3,
}

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]

export const CATEGORY_LABELS = {
  soz: 'So‘z',
  ibora: 'Ibora',
  harf: 'Harf (daktil)',
  raqam: 'Raqam',
  savol: 'Savol so‘zi',
  boshqa: 'Boshqa',
}
