// Professional 3D imo-ishora tarjimoni sahnasi (Three.js + GLTFLoader + MeshoptDecoder).
// - Realistik anatomik 3D inson modeli (interpreter.glb, 52+ suyak, 30 barmoq suyagi, 65 yuz morfi)
// - Studiya IBL (RoomEnvironment) + 3 nuqtali chiroq + 2048x2048 yumshoq soyalar
// - Interaktiv kamera: Oldidan / 3/4 burchak / Qo'llar yaqin + sichqoncha bilan 360° aylantirish va zoom
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HumanoidRetargeter } from './retarget'

export const CAMERA_PRESETS = {
  front: { yaw: 0, pitch: 0.03, distance: 1.86, target: [0, 1.35, 0.12], fov: 28 },
  angle: { yaw: 0.44, pitch: 0.06, distance: 1.8, target: [0, 1.34, 0.16], fov: 28 },
  hands: { yaw: 0.14, pitch: 0.04, distance: 1.1, target: [0, 1.31, 0.24], fov: 26 },
}

const MODEL_URL = '/models/interpreter.glb'

// 3D GLB faylini xotirada keshlash — sahifalar orasida qayta yuklash kechikishini yo'qotadi
let cachedModelBufferPromise = null
function fetchModelBuffer() {
  if (!cachedModelBufferPromise) {
    cachedModelBufferPromise = fetch(MODEL_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`GLB HTTP ${res.status}`)
        return res.arrayBuffer()
      })
      .catch((err) => {
        cachedModelBufferPromise = null
        throw err
      })
  }
  return cachedModelBufferPromise
}

function createStudioBackdropTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (ctx) {
    // Yumshoq studiya ko'k-kulrang foni: to'q kostyum va och teri qo'llar ikkalasi ham aniq ajralib turadi
    const grad = ctx.createRadialGradient(256, 200, 40, 256, 256, 360)
    grad.addColorStop(0, '#2a3a52')
    grad.addColorStop(0.55, '#172235')
    grad.addColorStop(1, '#0b1120')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 512, 512)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class AvatarScene {
  constructor(container, { onReady, onError } = {}) {
    this.container = container
    this.disposed = false
    this.ready = false
    this._onReady = onReady
    this._onError = onError
    this._retargeter = null
    this._avatarRoot = null
    this._lastFrame = null
    this._lastIdleTime = 0

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    this.scene = new THREE.Scene()
    this._bgTexture = createStudioBackdropTexture()
    this.scene.background = this._bgTexture

    this.camera = new THREE.PerspectiveCamera(CAMERA_PRESETS.front.fov, width / height, 0.08, 25)

    this._camCur = {
      yaw: CAMERA_PRESETS.front.yaw,
      pitch: CAMERA_PRESETS.front.pitch,
      distance: CAMERA_PRESETS.front.distance,
      target: [...CAMERA_PRESETS.front.target],
      fov: CAMERA_PRESETS.front.fov,
    }
    this._camGoal = {
      yaw: CAMERA_PRESETS.front.yaw,
      pitch: CAMERA_PRESETS.front.pitch,
      distance: CAMERA_PRESETS.front.distance,
      target: [...CAMERA_PRESETS.front.target],
      fov: CAMERA_PRESETS.front.fov,
    }
    this._applyCameraImmediate()

    const isMobileGpu = typeof window !== 'undefined' && window.innerWidth < 768
    this._isMobileGpu = isMobileGpu
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1.5 : 2))
    this.renderer.setSize(width, height, false)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.touchAction = 'none'
    this.renderer.domElement.style.cursor = 'grab'
    container.appendChild(this.renderer.domElement)

    // Studiya muhiti (IBL) — realistik teri, barmoq bo'g'imlari va kostyum matosi uchun
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const roomEnv = new RoomEnvironment()
    this._envRT = pmrem.fromScene(roomEnv, 0.04)
    this.scene.environment = this._envRT.texture
    roomEnv.dispose()
    pmrem.dispose()

    this._setupLights()
    this._setupStudioStage()
    this._setupControls()
    this._loadAvatarModel()

    this._onResize = () => this.resize()
    this._ro = new ResizeObserver(this._onResize)
    this._ro.observe(container)
  }

  // ------------------------------------------------------------ Kamera boshqaruvi
  setCameraPreset(name) {
    const p = CAMERA_PRESETS[name] || CAMERA_PRESETS.front
    this._camGoal.yaw = p.yaw
    this._camGoal.pitch = p.pitch
    this._camGoal.distance = p.distance
    this._camGoal.target = [...p.target]
    this._camGoal.fov = p.fov
  }

  _applyCameraImmediate() {
    const c = this._camCur
    const cosP = Math.cos(c.pitch)
    // Tor (telefon/kvadrat) ekranlarda bosh ustidagi panel va ikkala qo'l uchun yetarli bo'sh joy qoldirish
    const aspect = this.camera.aspect || 1.333
    const isNarrow = aspect < 1.25
    const aspectBoost = isNarrow ? Math.min(1.3, 1.26 / Math.max(aspect, 0.78)) : 1
    const yOffset = isNarrow ? 0.035 : 0
    const dist = c.distance * aspectBoost
    const targetY = c.target[1] + yOffset
    const x = c.target[0] + Math.sin(c.yaw) * cosP * dist
    const y = targetY + Math.sin(c.pitch) * dist
    const z = c.target[2] + Math.cos(c.yaw) * cosP * dist
    this.camera.position.set(x, y, z)
    this.camera.lookAt(c.target[0], targetY, c.target[2])
    if (Math.abs(this.camera.fov - c.fov) > 0.01) {
      this.camera.fov = c.fov
      this.camera.updateProjectionMatrix()
    }
  }

  _updateCameraSmooth(dt) {
    const k = 1 - Math.exp(-10 * Math.min(0.1, dt || 0.016))
    const c = this._camCur
    const g = this._camGoal
    c.yaw += (g.yaw - c.yaw) * k
    c.pitch += (g.pitch - c.pitch) * k
    c.distance += (g.distance - c.distance) * k
    c.fov += (g.fov - c.fov) * k
    for (let i = 0; i < 3; i++) c.target[i] += (g.target[i] - c.target[i]) * k
    this._applyCameraImmediate()
  }

  _setupControls() {
    const el = this.renderer.domElement
    const pointers = new Map()
    let lastPinchDist = 0

    const pinchDistance = () => {
      const pts = Array.from(pointers.values())
      if (pts.length < 2) return 0
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
    }

    this._onPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        lastPinchDist = pinchDistance()
      }
      el.style.cursor = 'grabbing'
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // ignore
      }
    }

    this._onPointerMove = (e) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      prev.x = e.clientX
      prev.y = e.clientY

      if (pointers.size >= 2) {
        // Telefon va planshetlarda ikki barmoq bilan yaqinlashtirish (pinch-to-zoom)
        const d = pinchDistance()
        if (lastPinchDist > 0 && d > 0) {
          const delta = (lastPinchDist - d) * 0.0045
          this._camGoal.distance = THREE.MathUtils.clamp(this._camGoal.distance + delta, 0.92, 2.55)
        }
        lastPinchDist = d
        return
      }

      this._camGoal.yaw = THREE.MathUtils.clamp(this._camGoal.yaw - dx * 0.0065, -1.25, 1.25)
      this._camGoal.pitch = THREE.MathUtils.clamp(this._camGoal.pitch + dy * 0.005, -0.28, 0.52)
    }

    this._onPointerUp = (e) => {
      if (!pointers.has(e.pointerId)) return
      pointers.delete(e.pointerId)
      if (pointers.size < 2) lastPinchDist = 0
      if (pointers.size === 0) el.style.cursor = 'grab'
      try {
        el.releasePointerCapture(e.pointerId)
      } catch {
        // ignore
      }
    }

    this._onWheel = (e) => {
      e.preventDefault()
      this._camGoal.distance = THREE.MathUtils.clamp(
        this._camGoal.distance + e.deltaY * 0.0012,
        0.92,
        2.55,
      )
    }

    this._onDblClick = () => {
      this.setCameraPreset('front')
    }

    el.addEventListener('pointerdown', this._onPointerDown)
    el.addEventListener('pointermove', this._onPointerMove)
    el.addEventListener('pointerup', this._onPointerUp)
    el.addEventListener('pointercancel', this._onPointerUp)
    el.addEventListener('wheel', this._onWheel, { passive: false })
    el.addEventListener('dblclick', this._onDblClick)
  }

  // ------------------------------------------------------------ Studiya yorug'ligi
  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85)
    this.scene.add(hemi)

    // Asosiy chiroq — qo'llar va barmoqlar ustida yumshoq va aniq chuqurlik soyalarini hosil qiladi
    const key = new THREE.DirectionalLight(0xfffcf5, 1.65)
    key.position.set(0.85, 2.25, 2.05)
    key.castShadow = true
    const shadowRes = this._isMobileGpu ? 1024 : 2048
    key.shadow.mapSize.set(shadowRes, shadowRes)
    key.shadow.camera.near = 0.6
    key.shadow.camera.far = 4.6
    key.shadow.camera.left = -0.62
    key.shadow.camera.right = 0.62
    key.shadow.camera.top = 1.92
    key.shadow.camera.bottom = 0.82
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.008
    key.target.position.set(0, 1.32, 0.16)
    this.scene.add(key)
    this.scene.add(key.target)

    // Chap tomondan to'ldiruvchi chiroq (barmoqlar orasidagi qora soyalarni yumshatadi)
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.78)
    fill.position.set(-1.35, 1.55, 1.55)
    this.scene.add(fill)

    // Pastki old qaytaruvchi chiroq — kaft ichki qismi va bukilgan barmoqlarni yaqqol yoritadi
    const handFill = new THREE.DirectionalLight(0xfef3c7, 0.42)
    handFill.position.set(0.05, 0.72, 1.75)
    this.scene.add(handFill)

    // Orqa kontur nuri — kostyum va qo'llarni fondan aniq ajratadi
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.75)
    rim.position.set(-0.35, 2.05, -1.65)
    this.scene.add(rim)
  }

  _setupStudioStage() {
    // Studiya orqa yumshoq yorug'lik halqasi
    const ringGeo = new THREE.RingGeometry(0.46, 0.475, 64)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.02
    this.scene.add(ring)
  }

  // ------------------------------------------------------------ 3D GLB Avatar yuklash
  async _loadAvatarModel() {
    try {
      const [buffer] = await Promise.all([fetchModelBuffer(), MeshoptDecoder.ready])
      if (this.disposed) return

      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)

      const gltf = await new Promise((resolve, reject) => {
        loader.parse(buffer.slice(0), '', resolve, reject)
      })
      if (this.disposed) return

      const model = gltf.scene
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true
          obj.receiveShadow = true
          obj.frustumCulled = false
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const m of mats) {
            if (m && m.isMeshStandardMaterial) {
              // Tabiiy mat kostyum va jonli studiya terisi (ortiqcha yaltirashsiz)
              m.roughness = Math.max(m.roughness ?? 0.76, 0.76)
              m.metalness = Math.min(m.metalness ?? 0.0, 0.03)
              m.envMapIntensity = 0.42
              m.needsUpdate = true
            }
          }
        }
      })

      this._avatarRoot = model
      this.scene.add(model)
      this._retargeter = new HumanoidRetargeter(model)

      // T-poza ko'rinib qolmasligi uchun darhol oxirgi (yoki dam olish) kadrni qo'llaymiz
      if (this._lastFrame) {
        this._retargeter.applyFrame(this._lastFrame, this._lastIdleTime)
      }
      this.ready = true
      this._onReady?.()
    } catch (err) {
      if (!this.disposed) {
        console.error('3D avatar yuklash xatosi:', err)
        this._onError?.(err)
      }
    }
  }

  /** Kadrni 3D avatarga qo'llash. */
  applyFrame(frame, idleTime = 0, dt = 0.016) {
    this._updateCameraSmooth(dt)
    if (frame) {
      this._lastFrame = frame
      this._lastIdleTime = idleTime
    }
    if (this._retargeter && frame) {
      this._retargeter.applyFrame(frame, idleTime)
    }
  }

  render() {
    if (!this.disposed) this.renderer.render(this.scene, this.camera)
  }

  resize() {
    if (this.disposed) return
    const w = this.container.clientWidth || 640
    const h = this.container.clientHeight || 480
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)
  }

  dispose() {
    this.disposed = true
    this._ro.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this._onPointerDown)
    el.removeEventListener('pointermove', this._onPointerMove)
    el.removeEventListener('pointerup', this._onPointerUp)
    el.removeEventListener('pointercancel', this._onPointerUp)
    el.removeEventListener('wheel', this._onWheel)
    el.removeEventListener('dblclick', this._onDblClick)
    el.remove()

    // Og'ir WebGL xotirasini bo'shatishni sahifa almashish animatsiyasidan keyinga suramiz (0ms qotish)
    const scene = this.scene
    const bgTexture = this._bgTexture
    const envRT = this._envRT
    const renderer = this.renderer
    const releaseGpu = () => {
      const disposedGeos = new Set()
      const disposedMats = new Set()
      scene.traverse((obj) => {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry)
          obj.geometry.dispose()
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const m of mats) {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m)
              if (m.map) m.map.dispose()
              if (m.normalMap) m.normalMap.dispose()
              if (m.roughnessMap) m.roughnessMap.dispose()
              m.dispose()
            }
          }
        }
      })
      if (bgTexture) bgTexture.dispose()
      if (envRT) envRT.dispose()
      renderer.dispose()
    }
    setTimeout(releaseGpu, 460)
  }
}
