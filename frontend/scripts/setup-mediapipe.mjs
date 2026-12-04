// MediaPipe WASM fayllarini public/ ga nusxalaydi va (ixtiyoriy) modellarni yuklab oladi,
// shunda sayt CDN'siz, lokal tarmoqda ham ishlaydi.
//   node scripts/setup-mediapipe.mjs            -> wasm + modellar
//   node scripts/setup-mediapipe.mjs --wasm-only -> faqat wasm
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const outDir = join(root, 'public', 'mediapipe')
const wasmDst = join(outDir, 'wasm')

if (existsSync(wasmSrc)) {
  mkdirSync(wasmDst, { recursive: true })
  cpSync(wasmSrc, wasmDst, { recursive: true })
  console.log('[mediapipe] WASM fayllari nusxalandi ->', wasmDst)
} else {
  console.warn('[mediapipe] node_modules/@mediapipe/tasks-vision topilmadi')
}

if (process.argv.includes('--wasm-only')) process.exit(0)

const MODELS = {
  'hand_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'pose_landmarker_lite.task':
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  'face_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
}

const modelsDir = join(outDir, 'models')
mkdirSync(modelsDir, { recursive: true })
for (const [name, url] of Object.entries(MODELS)) {
  const dst = join(modelsDir, name)
  if (existsSync(dst)) {
    console.log('[mediapipe] mavjud:', name)
    continue
  }
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    writeFileSync(dst, Buffer.from(await res.arrayBuffer()))
    console.log('[mediapipe] yuklandi:', name)
  } catch (e) {
    console.warn(`[mediapipe] ${name} yuklanmadi (${e.message}). Sayt CDN'dan foydalanadi.`)
  }
}
