// Yuqori aniqlikdagi 3D imo-ishora tarjimoni avatari (Three.js):
// - Anatomik gavda va zamonaviy tarjimon libosi (to'q mat fon — qo'llar aniq ajralib turishi uchun)
// - Hajmli (3D qalinlikka ega) kaft, bo'g'imli ingichkalashuvchi barmoqlar, tirnoqlar
// - Kontur chiziqlar (inverted-hull outline) va yumshoq soyalar — qo'l va barmoqlar ustma-ust
//   kelganda ham hech qachon bir-biriga qo'shilib (yopishib) ketmaydi
// - Interaktiv kamera: sichqoncha/barmoq bilan aylantirish, zoom va tayyor rakurslar
import * as THREE from 'three'
import { F, HAND_CONNECTIONS, P } from '../lib/landmarks'

const UP = new THREE.Vector3(0, 1, 0)
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()
const tmpC = new THREE.Vector3()
const tmpDir = new THREE.Vector3()
const tmpMid = new THREE.Vector3()
const tmpQuat = new THREE.Quaternion()
const tmpMat = new THREE.Matrix4()

export const CAMERA_PRESETS = {
  front: { yaw: 0, pitch: 0.04, distance: 1.9, target: [0, 1.28, 0.07], fov: 30 },
  angle: { yaw: 0.46, pitch: 0.08, distance: 1.86, target: [0, 1.28, 0.09], fov: 30 },
  hands: { yaw: 0.14, pitch: 0.05, distance: 1.22, target: [0, 1.26, 0.15], fov: 28 },
}

function setBone(mesh, a, b, radius, extraLen = 0) {
  tmpA.set(a[0], a[1], a[2])
  tmpB.set(b[0], b[1], b[2])
  tmpDir.subVectors(tmpB, tmpA)
  const len = tmpDir.length()
  if (len < 1e-5) {
    mesh.visible = false
    return
  }
  mesh.visible = true
  tmpMid.addVectors(tmpA, tmpB).multiplyScalar(0.5)
  mesh.position.copy(tmpMid)
  tmpDir.divideScalar(len)
  tmpQuat.setFromUnitVectors(UP, tmpDir)
  mesh.quaternion.copy(tmpQuat)
  mesh.scale.set(radius, Math.max(1e-4, len + extraLen), radius)
}

function createStudioBackdropTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 210, 30, 256, 256, 340)
    grad.addColorStop(0, '#1e293b')
    grad.addColorStop(0.55, '#0f172a')
    grad.addColorStop(1, '#070b14')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 512, 512)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class AvatarScene {
  constructor(container) {
    this.container = container
    this.disposed = false
    this.outlineEnabled = true

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    this.scene = new THREE.Scene()
    this._bgTexture = createStudioBackdropTexture()
    this.scene.background = this._bgTexture

    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 20)

    // Interaktiv kamera holati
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
    this._activePreset = 'front'
    this._applyCameraImmediate()

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    this.renderer.domElement.style.touchAction = 'none'
    this.renderer.domElement.style.cursor = 'grab'
    container.appendChild(this.renderer.domElement)

    this._outlineMeshes = []
    this._setupLights()
    this._setupBackdrop()
    this._buildCharacter()
    this._setupControls()

    this._onResize = () => this.resize()
    this._ro = new ResizeObserver(this._onResize)
    this._ro.observe(container)
  }

  // ------------------------------------------------------------ Kamera boshqaruvi
  setCameraPreset(name) {
    const p = CAMERA_PRESETS[name] || CAMERA_PRESETS.front
    this._activePreset = name in CAMERA_PRESETS ? name : 'front'
    this._camGoal.yaw = p.yaw
    this._camGoal.pitch = p.pitch
    this._camGoal.distance = p.distance
    this._camGoal.target = [...p.target]
    this._camGoal.fov = p.fov
  }

  setOutlineEnabled(enabled) {
    this.outlineEnabled = !!enabled
    for (const m of this._outlineMeshes) {
      m.visible = this.outlineEnabled
    }
  }

  _applyCameraImmediate() {
    const c = this._camCur
    const cosP = Math.cos(c.pitch)
    const x = c.target[0] + Math.sin(c.yaw) * cosP * c.distance
    const y = c.target[1] + Math.sin(c.pitch) * c.distance
    const z = c.target[2] + Math.cos(c.yaw) * cosP * c.distance
    this.camera.position.set(x, y, z)
    this.camera.lookAt(c.target[0], c.target[1], c.target[2])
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
    let dragging = false
    let lastX = 0
    let lastY = 0

    this._onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      el.style.cursor = 'grabbing'
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // ignore
      }
    }

    this._onPointerMove = (e) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      this._camGoal.yaw = THREE.MathUtils.clamp(this._camGoal.yaw - dx * 0.0065, -1.25, 1.25)
      this._camGoal.pitch = THREE.MathUtils.clamp(this._camGoal.pitch + dy * 0.005, -0.32, 0.55)
    }

    this._onPointerUp = (e) => {
      if (!dragging) return
      dragging = false
      el.style.cursor = 'grab'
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
        1.05,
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

  // ------------------------------------------------------------ Yorug'lik va studiya sahnasi
  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.1)
    this.scene.add(hemi)

    // Asosiy studiya chirog'i — qo'llarning gavda va bir-biriga yumshoq soyasini hosil qiladi
    const key = new THREE.DirectionalLight(0xfffbeb, 1.55)
    key.position.set(0.95, 2.35, 2.15)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.near = 0.5
    key.shadow.camera.far = 5.0
    key.shadow.camera.left = -0.75
    key.shadow.camera.right = 0.75
    key.shadow.camera.top = 1.95
    key.shadow.camera.bottom = 0.65
    key.shadow.bias = -0.0008
    key.shadow.normalBias = 0.012
    key.target.position.set(0, 1.25, 0.1)
    this.scene.add(key)
    this.scene.add(key.target)

    // Chapdan yumshoq to'ldiruvchi chiroq (barmoq bo'g'imlaridagi qora soyani yo'qotadi)
    const fill = new THREE.DirectionalLight(0xbae6fd, 0.72)
    fill.position.set(-1.5, 1.55, 1.6)
    this.scene.add(fill)

    // Pastdan yengil qaytaruvchi nur — kaft osti va bukilgan barmoqlar aniq ko'rinishi uchun
    const bounce = new THREE.DirectionalLight(0xfde68a, 0.34)
    bounce.position.set(0, 0.55, 1.65)
    this.scene.add(bounce)

    // Orqa kontur nuri (siluetni fondan ajratadi)
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65)
    rim.position.set(-0.3, 2.1, -1.7)
    this.scene.add(rim)
  }

  _setupBackdrop() {
    const floorGeo = new THREE.CircleGeometry(2.2, 64)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.05 })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.74
    floor.receiveShadow = true
    this.scene.add(floor)

    const ringGeo = new THREE.RingGeometry(0.42, 0.44, 64)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.742
    this.scene.add(ring)
  }

  // ------------------------------------------------------------ 3D Inson Avatari
  _registerOutline(mesh) {
    this._outlineMeshes.push(mesh)
    return mesh
  }

  _buildCharacter() {
    this.root = new THREE.Group()
    this.scene.add(this.root)

    // Materiallar: imo-ishora tarjimonlari standartiga mos (to'q mat kiyim + iliq tabiiy teri rangi)
    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0xf4c7a5,
      roughness: 0.52,
      metalness: 0.01,
    })
    this.palmSkinMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.54,
      metalness: 0.01,
    })
    this.nailMat = new THREE.MeshStandardMaterial({
      color: 0xfce7d6,
      roughness: 0.32,
      metalness: 0.03,
    })
    // Kontur chizig'i (qo'l va barmoqlar ustma-ust kelganda ularni aniq ajratib ko'rsatadi)
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x3b1d12,
      side: THREE.BackSide,
    })

    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.04 })
    const innerShirtMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.02 })
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
    const collarTrimMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.55, metalness: 0.08 })
    const cuffLeftMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, metalness: 0.1 })
    const cuffRightMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45, metalness: 0.1 })
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.78, metalness: 0.03 })
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x452715, roughness: 0.3 })
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090d16 })
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xc25953, roughness: 0.48 })
    const mouthInnerMat = new THREE.MeshBasicMaterial({ color: 0x3b0d11 })

    // Umumiy bazaviy shakllar
    this._unitSphere = new THREE.SphereGeometry(1, 18, 14)
    this._taperForearmGeo = new THREE.CylinderGeometry(0.72, 1.0, 1, 18)
    this._taperForearmOutlineGeo = new THREE.CylinderGeometry(0.73, 1.0, 1, 16, 1, true)
    this._taperUpperGeo = new THREE.CylinderGeometry(0.82, 1.0, 1, 18)
    this._taperFingerGeo = new THREE.CylinderGeometry(0.86, 1.0, 1, 14)
    this._taperFingerOutlineGeo = new THREE.CylinderGeometry(0.87, 1.0, 1, 12, 1, true)
    this._cylGeo = new THREE.CylinderGeometry(1, 1, 1, 16)

    // ---------------- 1. Anatomik Gavda (Torso) ----------------
    this.torsoGroup = new THREE.Group()
    this.root.add(this.torsoGroup)

    // Beldan yelkagacha silliq inson qomati profili (yelka y=0 da joylashadi)
    const torsoProfile = [
      new THREE.Vector2(0.0, -0.52),
      new THREE.Vector2(0.146, -0.50),
      new THREE.Vector2(0.136, -0.37),
      new THREE.Vector2(0.152, -0.22),
      new THREE.Vector2(0.175, -0.09),
      new THREE.Vector2(0.158, -0.02),
      new THREE.Vector2(0.064, 0.015),
      new THREE.Vector2(0.0, 0.018),
    ]
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 32)
    const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat)
    // Yassi va anatomik ko'krak qafasi (Z bo'yicha 0.45 — qo'llar gavdaga hech qachon tegmaydi)
    torsoMesh.scale.set(1.08, 1.0, 0.45)
    torsoMesh.castShadow = true
    torsoMesh.receiveShadow = true
    this.torsoGroup.add(torsoMesh)

    // Beldan pastki qism (studiya poligacha tabiiy tushadi — havoda muallaq turmaydi)
    const lowerProfile = [
      new THREE.Vector2(0.0, -0.68),
      new THREE.Vector2(0.142, -0.67),
      new THREE.Vector2(0.148, -0.50),
      new THREE.Vector2(0.0, -0.49),
    ]
    const lowerMesh = new THREE.Mesh(new THREE.LatheGeometry(lowerProfile, 28), pantsMat)
    lowerMesh.scale.set(1.06, 1.0, 0.44)
    lowerMesh.receiveShadow = true
    this.torsoGroup.add(lowerMesh)

    // Ichki V-yoqa futbolka va nafis yoqa hoshiyasi
    const vInsertGeo = new THREE.ConeGeometry(0.066, 0.17, 18)
    const vInsert = new THREE.Mesh(vInsertGeo, innerShirtMat)
    vInsert.rotation.x = Math.PI
    vInsert.scale.set(1.0, 1.0, 0.35)
    vInsert.position.set(0, -0.065, 0.064)
    this.torsoGroup.add(vInsert)

    const collarArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.064, 0.0085, 10, 28, Math.PI * 1.15),
      collarTrimMat,
    )
    collarArc.rotation.set(Math.PI * 0.58, 0, -Math.PI * 0.075)
    collarArc.position.set(0, 0.006, 0.014)
    this.torsoGroup.add(collarArc)

    // ---------------- 2. Bo'yin va Bosh ----------------
    this.neck = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.0, 1, 18), this.skinMat)
    this.neck.castShadow = true
    this.root.add(this.neck)

    this.headGroup = new THREE.Group()
    this.root.add(this.headGroup)

    // Inson yuzi shaklidagi bosh (iyak tomonga tabiiy ingichkalashgan)
    const headGeo = new THREE.SphereGeometry(1, 32, 26)
    const hPos = headGeo.attributes.position
    for (let i = 0; i < hPos.count; i++) {
      let x = hPos.getX(i)
      let y = hPos.getY(i)
      let z = hPos.getZ(i)
      if (y < 0) {
        const jawTaper = 1 - 0.16 * Math.min(1, -y)
        x *= jawTaper
        z *= 1 - 0.06 * Math.min(1, -y)
      }
      if (z > 0 && y < -0.55) {
        z += 0.05 * (1 + y) // iyak shakli
      }
      hPos.setXYZ(i, x, y, z)
    }
    headGeo.computeVertexNormals()
    const headMesh = new THREE.Mesh(headGeo, this.skinMat)
    headMesh.scale.set(0.102, 0.124, 0.108)
    headMesh.castShadow = true
    headMesh.receiveShadow = true
    this.headGroup.add(headMesh)

    // Zamonaviy tartibli soch turmagi (qoshlarni to'smaydi!)
    const hairCapGeo = new THREE.SphereGeometry(1, 30, 22)
    const hcPos = hairCapGeo.attributes.position
    for (let i = 0; i < hcPos.count; i++) {
      let x = hcPos.getX(i)
      let y = hcPos.getY(i)
      let z = hcPos.getZ(i)
      // Yuzning old qismini ochiq qoldiramiz
      if (z > 0.18 && y < 0.48) {
        z = 0.18
      }
      if (y < -0.35) y = -0.35
      hcPos.setXYZ(i, x, y, z)
    }
    hairCapGeo.computeVertexNormals()
    const hairCap = new THREE.Mesh(hairCapGeo, hairMat)
    hairCap.scale.set(0.108, 0.122, 0.114)
    hairCap.position.set(0, 0.016, -0.012)
    hairCap.castShadow = true
    this.headGroup.add(hairCap)

    // Peshona ustidagi yengil soch hajmi (fringe)
    const fringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.095, 8, 16), hairMat)
    fringe.rotation.z = Math.PI / 2 - 0.08
    fringe.rotation.x = 0.22
    fringe.scale.set(0.72, 1.0, 0.65)
    fringe.position.set(0.004, 0.096, 0.068)
    this.headGroup.add(fringe)

    // Quloqlar
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(this._unitSphere, this.skinMat)
      ear.scale.set(0.017, 0.029, 0.015)
      ear.rotation.y = s * -0.2
      ear.position.set(s * 0.099, -0.004, -0.004)
      this.headGroup.add(ear)
    }

    // Ifodali ko'zlar (sklera + qorachiq + jonli nur nuqtasi + qovoq) va qoshlar
    this.eyes = []
    this.brows = []
    const browGeo = new THREE.CapsuleGeometry(0.0042, 0.026, 6, 10)
    for (const s of [-1, 1]) {
      const eyeGroup = new THREE.Group()
      eyeGroup.position.set(s * 0.036, 0.012, 0.095)
      this.headGroup.add(eyeGroup)

      const sclera = new THREE.Mesh(this._unitSphere, scleraMat)
      sclera.scale.set(0.0155, 0.0125, 0.01)
      eyeGroup.add(sclera)

      const iris = new THREE.Mesh(this._unitSphere, irisMat)
      iris.scale.set(0.0092, 0.0098, 0.006)
      iris.position.set(0, 0, 0.0065)
      eyeGroup.add(iris)

      const pupil = new THREE.Mesh(this._unitSphere, pupilMat)
      pupil.scale.set(0.0048, 0.0052, 0.004)
      pupil.position.set(0, 0, 0.0098)
      eyeGroup.add(pupil)

      const catchlight = new THREE.Mesh(this._unitSphere, catchlightMat)
      catchlight.scale.set(0.002, 0.002, 0.002)
      catchlight.position.set(0.0028, 0.0032, 0.0125)
      eyeGroup.add(catchlight)

      this.eyes.push(eyeGroup)

      const brow = new THREE.Mesh(browGeo, hairMat)
      brow.rotation.z = Math.PI / 2 - s * 0.07
      brow.rotation.y = s * -0.18
      brow.position.set(s * 0.037, 0.037, 0.099)
      this.headGroup.add(brow)
      this.brows.push({ mesh: brow, side: s })
    }

    // Burun (qirra + yumshoq uchi)
    const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.022, 6, 10), this.skinMat)
    noseBridge.rotation.x = -0.22
    noseBridge.scale.set(0.85, 1, 0.9)
    noseBridge.position.set(0, 0.003, 0.104)
    this.headGroup.add(noseBridge)

    const noseTip = new THREE.Mesh(this._unitSphere, this.skinMat)
    noseTip.scale.set(0.0125, 0.0105, 0.013)
    noseTip.position.set(0, -0.012, 0.111)
    this.headGroup.add(noseTip)

    // Og'iz va lablar
    this.mouthGroup = new THREE.Group()
    this.mouthGroup.position.set(0, -0.043, 0.096)
    this.headGroup.add(this.mouthGroup)

    this.mouthInner = new THREE.Mesh(this._unitSphere, mouthInnerMat)
    this.mouthInner.scale.set(0.018, 0.002, 0.006)
    this.mouthGroup.add(this.mouthInner)

    this.upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0035, 0.026, 6, 10), lipMat)
    this.upperLip.rotation.z = Math.PI / 2
    this.upperLip.position.set(0, 0.0022, 0.003)
    this.mouthGroup.add(this.upperLip)

    this.lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.024, 6, 10), lipMat)
    this.lowerLip.rotation.z = Math.PI / 2
    this.lowerLip.position.set(0, -0.0025, 0.0025)
    this.mouthGroup.add(this.lowerLip)

    // ---------------- 3. Yelkalar, tirsaklar, bilaklar ----------------
    this.limbs = {
      lUpper: new THREE.Mesh(this._taperUpperGeo, jacketMat),
      rUpper: new THREE.Mesh(this._taperUpperGeo, jacketMat),
      lFore: new THREE.Mesh(this._taperForearmGeo, this.skinMat),
      rFore: new THREE.Mesh(this._taperForearmGeo, this.skinMat),
    }
    Object.values(this.limbs).forEach((m) => {
      m.castShadow = true
      m.receiveShadow = true
      this.root.add(m)
    })

    // Bilak va tirsak kontur chiziqlari (qo'l gavda oldidan o'tganda aniq ko'rinadi)
    this.foreOutlines = {
      l: this._registerOutline(new THREE.Mesh(this._taperForearmOutlineGeo, this.outlineMat)),
      r: this._registerOutline(new THREE.Mesh(this._taperForearmOutlineGeo, this.outlineMat)),
    }
    this.root.add(this.foreOutlines.l, this.foreOutlines.r)

    // Yelka va tirsak bo'g'imlari + yeng manjeti
    this.armJoints = []
    for (let i = 0; i < 6; i++) {
      const mat = i < 2 ? jacketMat : this.skinMat
      const j = new THREE.Mesh(this._unitSphere, mat)
      j.castShadow = true
      j.receiveShadow = true
      this.root.add(j)
      this.armJoints.push(j)
    }

    // Tirsakdagi qayrilgan yeng manjeti va bilaklardagi rangli tasma (chap/o'ng qo'lni ham farqlaydi)
    this.sleeveCuffs = {
      l: new THREE.Mesh(this._cylGeo, jacketMat),
      r: new THREE.Mesh(this._cylGeo, jacketMat),
    }
    this.wristBands = {
      l: new THREE.Mesh(this._cylGeo, cuffLeftMat),
      r: new THREE.Mesh(this._cylGeo, cuffRightMat),
    }
    this.root.add(this.sleeveCuffs.l, this.sleeveCuffs.r, this.wristBands.l, this.wristBands.r)

    // ---------------- 4. Yuqori aniqlikdagi 3D Qo'llar ----------------
    this.hands = {
      l: this._createHand('l'),
      r: this._createHand('r'),
    }
  }

  _createHand(side) {
    const joints = []
    const jointOutlines = []
    for (let i = 0; i < 21; i++) {
      const m = new THREE.Mesh(this._unitSphere, this.skinMat)
      m.castShadow = true
      m.receiveShadow = true
      this.root.add(m)
      joints.push(m)

      const om = this._registerOutline(new THREE.Mesh(this._unitSphere, this.outlineMat))
      this.root.add(om)
      jointOutlines.push(om)
    }

    const bones = []
    const boneOutlines = []
    for (let idx = 0; idx < HAND_CONNECTIONS.length; idx++) {
      const m = new THREE.Mesh(this._taperFingerGeo, this.skinMat)
      m.castShadow = true
      m.receiveShadow = true
      this.root.add(m)
      bones.push(m)

      const om = this._registerOutline(new THREE.Mesh(this._taperFingerOutlineGeo, this.outlineMat))
      this.root.add(om)
      boneOutlines.push(om)
    }

    // 3D Hajmli (qalinlikka ega) kaft: 24 ta uchburchak (old kaft + orqa kaft + yon devorlar)
    const triCount = 24
    const palmGeo = new THREE.BufferGeometry()
    const palmPos = new Float32Array(triCount * 3 * 3)
    const palmCol = new Float32Array(triCount * 3 * 3)
    palmGeo.setAttribute('position', new THREE.BufferAttribute(palmPos, 3))
    palmGeo.setAttribute('color', new THREE.BufferAttribute(palmCol, 3))

    // Kaftning ichki tomoni biroz iliqroq pushti-shaftoli, ustki tomoni esa teri rangida
    const frontColor = new THREE.Color(0xe6ac8a)
    const backColor = new THREE.Color(0xf4c7a5)
    const sideColor = new THREE.Color(0xedb997)
    for (let t = 0; t < triCount; t++) {
      const c = t < 6 ? frontColor : t < 12 ? backColor : sideColor
      for (let v = 0; v < 3; v++) {
        const base = (t * 3 + v) * 3
        palmCol[base] = c.r
        palmCol[base + 1] = c.g
        palmCol[base + 2] = c.b
      }
    }

    const palm = new THREE.Mesh(palmGeo, this.palmSkinMat)
    palm.castShadow = true
    palm.receiveShadow = true
    this.root.add(palm)

    // Kaft kontur chizig'i (biroz kengaytirilgan ikkinchi yopiq sirt)
    const palmOutlineGeo = new THREE.BufferGeometry()
    const palmOutlinePos = new Float32Array(triCount * 3 * 3)
    palmOutlineGeo.setAttribute('position', new THREE.BufferAttribute(palmOutlinePos, 3))
    const palmOutline = this._registerOutline(new THREE.Mesh(palmOutlineGeo, this.outlineMat))
    this.root.add(palmOutline)

    // 5 ta barmoq uchida tirnoqlar (barmoq ichkariga yoki tashqariga qaraganini darhol bildiradi)
    const nails = []
    for (let i = 0; i < 5; i++) {
      const nail = new THREE.Mesh(this._unitSphere, this.nailMat)
      this.root.add(nail)
      nails.push(nail)
    }

    return {
      side,
      joints,
      jointOutlines,
      bones,
      boneOutlines,
      palm,
      palmPos,
      palmOutline,
      palmOutlinePos,
      nails,
    }
  }

  _writeTri(arr, offset, a, b, c) {
    arr[offset] = a[0]; arr[offset + 1] = a[1]; arr[offset + 2] = a[2]
    arr[offset + 3] = b[0]; arr[offset + 4] = b[1]; arr[offset + 5] = b[2]
    arr[offset + 6] = c[0]; arr[offset + 7] = c[1]; arr[offset + 8] = c[2]
    return offset + 9
  }

  _updateVolumetricPalm(hand, pts, palmNormal) {
    // O'ng va chap qo'l uchun +palmNormal atrofida soat miliga teskari (CCW) halqa
    const ringIndices = hand.side === 'r' ? [0, 1, 5, 9, 13, 17] : [0, 17, 13, 9, 5, 1]
    const ringThickness = hand.side === 'r'
      ? [0.0085, 0.0072, 0.0058, 0.0058, 0.0056, 0.0055]
      : [0.0085, 0.0055, 0.0056, 0.0058, 0.0058, 0.0072]

    const cx = (pts[0][0] + pts[5][0] + pts[9][0] + pts[13][0] + pts[17][0]) / 5
    const cy = (pts[0][1] + pts[5][1] + pts[9][1] + pts[13][1] + pts[17][1]) / 5
    const cz = (pts[0][2] + pts[5][2] + pts[9][2] + pts[13][2] + pts[17][2]) / 5
    const center = [cx, cy, cz]

    const fillMesh = (arr, inflate) => {
      const cThick = 0.0082 + inflate
      const cFront = [
        cx + palmNormal.x * cThick,
        cy + palmNormal.y * cThick,
        cz + palmNormal.z * cThick,
      ]
      const cBack = [
        cx - palmNormal.x * cThick,
        cy - palmNormal.y * cThick,
        cz - palmNormal.z * cThick,
      ]

      const Fp = []
      const Bp = []
      for (let i = 0; i < 6; i++) {
        const p = pts[ringIndices[i]]
        // Kontur sirti markazdan ham inflate miqdoriga kengayadi
        let rx = p[0] - center[0]
        let ry = p[1] - center[1]
        let rz = p[2] - center[2]
        const rl = Math.hypot(rx, ry, rz) || 1
        const px = p[0] + (rx / rl) * inflate
        const py = p[1] + (ry / rl) * inflate
        const pz = p[2] + (rz / rl) * inflate

        const th = ringThickness[i] + inflate
        Fp.push([px + palmNormal.x * th, py + palmNormal.y * th, pz + palmNormal.z * th])
        Bp.push([px - palmNormal.x * th, py - palmNormal.y * th, pz - palmNormal.z * th])
      }

      let k = 0
      // 6 ta old kaft uchburchagi (+palmNormal)
      for (let i = 0; i < 6; i++) {
        k = this._writeTri(arr, k, cFront, Fp[i], Fp[(i + 1) % 6])
      }
      // 6 ta orqa kaft uchburchagi (-palmNormal)
      for (let i = 0; i < 6; i++) {
        k = this._writeTri(arr, k, cBack, Bp[(i + 1) % 6], Bp[i])
      }
      // 12 ta yon qirra uchburchagi
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6
        k = this._writeTri(arr, k, Fp[i], Bp[i], Bp[j])
        k = this._writeTri(arr, k, Fp[i], Bp[j], Fp[j])
      }
    }

    fillMesh(hand.palmPos, 0)
    hand.palm.geometry.attributes.position.needsUpdate = true
    hand.palm.geometry.computeVertexNormals()

    fillMesh(hand.palmOutlinePos, 0.0015)
    hand.palmOutline.geometry.attributes.position.needsUpdate = true
  }

  _jointRadius(i) {
    if (i === 0) return 0.0175 // bilak
    if (i === 1) return 0.0098
    if (i === 2) return 0.0086
    if (i === 3) return 0.0076
    if (i === 4) return 0.0068 // bosh barmoq uchi
    const step = (i - 5) % 4 // 0=MCP, 1=PIP, 2=DIP, 3=TIP
    const fingerIdx = Math.floor((i - 5) / 4) // 0=ko'rsatkich .. 3=jimjiloq
    const scale = fingerIdx === 3 ? 0.88 : fingerIdx === 1 ? 1.03 : 0.97
    const base = [0.0082, 0.0072, 0.0063, 0.0055][step]
    return base * scale
  }

  _updateHand(hand, pts) {
    if (!pts) return

    // Kaft normali (kaftning ichki tomonidan tashqariga yo'nalgan birlik vektor)
    tmpA.set(pts[5][0] - pts[0][0], pts[5][1] - pts[0][1], pts[5][2] - pts[0][2])
    tmpB.set(pts[17][0] - pts[0][0], pts[17][1] - pts[0][1], pts[17][2] - pts[0][2])
    if (hand.side === 'r') tmpC.crossVectors(tmpA, tmpB)
    else tmpC.crossVectors(tmpB, tmpA)
    if (tmpC.lengthSq() < 1e-8) tmpC.set(0, 0, 1)
    else tmpC.normalize()
    const palmNormal = { x: tmpC.x, y: tmpC.y, z: tmpC.z }

    const outlinePad = 0.00145

    // 21 ta bo'g'im va ularning konturlari
    for (let i = 0; i < 21; i++) {
      const p = pts[i]
      const r = this._jointRadius(i)
      hand.joints[i].position.set(p[0], p[1], p[2])
      hand.joints[i].scale.setScalar(r)

      hand.jointOutlines[i].position.set(p[0], p[1], p[2])
      hand.jointOutlines[i].scale.setScalar(r + outlinePad)
      hand.jointOutlines[i].visible = this.outlineEnabled
    }

    // Suyaklar: kaft ichidagi bog'lamlar hajmli kaft ichida bo'lgani uchun faqat barmoq va qirra suyaklarini chizamiz
    HAND_CONNECTIONS.forEach(([a, b], idx) => {
      const internalPalm = (a === 0 && b === 5) || (a === 5 && b === 9) || (a === 9 && b === 13) || (a === 13 && b === 17)
      if (internalPalm) {
        hand.bones[idx].visible = false
        hand.boneOutlines[idx].visible = false
        return
      }
      const r = this._jointRadius(a)
      setBone(hand.bones[idx], pts[a], pts[b], r)
      setBone(hand.boneOutlines[idx], pts[a], pts[b], r + outlinePad)
      hand.boneOutlines[idx].visible = hand.bones[idx].visible && this.outlineEnabled
    })

    // 3D Hajmli kaft
    this._updateVolumetricPalm(hand, pts, palmNormal)
    hand.palmOutline.visible = this.outlineEnabled

    // 5 ta barmoq uchida tirnoqlar (orqa -palmNormal tomonda)
    const tipPairs = [
      [3, 4],
      [7, 8],
      [11, 12],
      [15, 16],
      [19, 20],
    ]
    tipPairs.forEach(([dipIdx, tipIdx], nIdx) => {
      const nail = hand.nails[nIdx]
      const dip = pts[dipIdx]
      const tip = pts[tipIdx]
      tmpDir.set(tip[0] - dip[0], tip[1] - dip[1], tip[2] - dip[2])
      const len = tmpDir.length()
      if (len < 1e-4) {
        nail.visible = false
        return
      }
      nail.visible = true
      tmpDir.divideScalar(len)
      // Barmoq uchining ustki (-palmNormal) yuzasi bo'yicha yo'naltiramiz
      tmpB.set(-palmNormal.x, -palmNormal.y, -palmNormal.z)
      tmpB.addScaledVector(tmpDir, -tmpB.dot(tmpDir))
      if (tmpB.lengthSq() < 1e-6) tmpB.set(0, 0, -1)
      else tmpB.normalize()
      tmpA.crossVectors(tmpDir, tmpB).normalize()
      tmpMat.makeBasis(tmpA, tmpDir, tmpB)
      nail.quaternion.setFromRotationMatrix(tmpMat)

      const r = this._jointRadius(tipIdx)
      nail.position.set(
        tip[0] - tmpDir.x * 0.0022 + tmpB.x * (r * 0.78),
        tip[1] - tmpDir.y * 0.0022 + tmpB.y * (r * 0.78),
        tip[2] - tmpDir.z * 0.0022 + tmpB.z * (r * 0.78),
      )
      nail.scale.set(r * 0.72, r * 0.92, r * 0.25)
    })
  }

  /** Kadrni 3D avatarga qo'llash (pose + lh + rh + face + head). */
  applyFrame(frame, idleTime = 0, dt = 0.016) {
    this._updateCameraSmooth(dt)
    if (!frame) return
    const p = frame.pose
    const ls = p[P.LSH]
    const rs = p[P.RSH]
    const shMid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2, (ls[2] + rs[2]) / 2]
    const breath = Math.sin(idleTime * 1.7) * 0.003

    // Gavda
    this.torsoGroup.position.set(shMid[0], shMid[1] + breath, shMid[2] - 0.015)
    const shAngle = Math.atan2(ls[2] - rs[2], ls[0] - rs[0])
    this.torsoGroup.rotation.set(0, -shAngle * 0.45, (ls[1] - rs[1]) * 0.35)

    // Bosh va bo'yin
    const headPos = [
      p[P.NOSE][0] * 0.4 + shMid[0] * 0.6,
      Math.max(shMid[1] + 0.2, p[P.NOSE][1] * 0.4 + (shMid[1] + 0.205) * 0.6) + breath,
      shMid[2] + 0.018,
    ]
    const neckBase = [shMid[0], shMid[1] + 0.008 + breath, shMid[2] - 0.004]
    const neckTop = [headPos[0], headPos[1] - 0.088, headPos[2] - 0.008]
    setBone(this.neck, neckBase, neckTop, 0.043)
    this.headGroup.position.set(headPos[0], headPos[1], headPos[2])

    if (frame.head) {
      const [pitch, yaw, roll] = frame.head
      this.headGroup.rotation.set(
        THREE.MathUtils.clamp(pitch * 0.7, -0.42, 0.42),
        THREE.MathUtils.clamp(-yaw * 0.75, -0.58, 0.58),
        THREE.MathUtils.clamp(-roll * 0.7, -0.38, 0.38),
      )
    } else {
      this.headGroup.rotation.set(Math.sin(idleTime * 0.8) * 0.012, Math.sin(idleTime * 0.55) * 0.028, 0)
    }

    // Yuz ifodasi (ko'z pirpiratish, qosh va lablar)
    const fc = frame.face
    const autoBlink = Math.pow(Math.max(0, Math.sin(idleTime * 0.85)), 56)
    const blinkL = fc ? Math.max(fc[F.eyeBlinkLeft], autoBlink * 0.5) : autoBlink
    const blinkR = fc ? Math.max(fc[F.eyeBlinkRight], autoBlink * 0.5) : autoBlink
    this.eyes[0].scale.y = Math.max(0.1, 1 - blinkR)
    this.eyes[1].scale.y = Math.max(0.1, 1 - blinkL)

    const browUp = fc ? fc[F.browInnerUp] : 0
    const browDownL = fc ? fc[F.browDownLeft] : 0
    const browDownR = fc ? fc[F.browDownRight] : 0
    this.brows.forEach(({ mesh, side }) => {
      const down = side < 0 ? browDownR : browDownL
      mesh.position.y = 0.037 + browUp * 0.012 - down * 0.008
      mesh.rotation.z = Math.PI / 2 - side * (0.07 - browUp * 0.16 + down * 0.2)
    })

    const jaw = fc ? fc[F.jawOpen] : 0
    const smile = fc ? (fc[F.mouthSmileLeft] + fc[F.mouthSmileRight]) * 0.5 : 0.14
    const pucker = fc ? fc[F.mouthPucker] : 0
    const widthScale = 1 + smile * 0.28 - pucker * 0.3
    this.mouthGroup.scale.x = widthScale
    this.upperLip.position.y = 0.002 + jaw * 0.005 + smile * 0.0015
    this.lowerLip.position.y = -0.0024 - jaw * 0.012 + smile * 0.001
    this.mouthInner.visible = jaw > 0.05
    this.mouthInner.scale.set(0.015, 0.002 + jaw * 0.012, 0.005)
    this.mouthInner.position.y = -jaw * 0.0035

    // Yelka -> tirsak -> bilak
    setBone(this.limbs.lUpper, p[P.LSH], p[P.LEL], 0.045)
    setBone(this.limbs.rUpper, p[P.RSH], p[P.REL], 0.045)
    setBone(this.limbs.lFore, p[P.LEL], p[P.LWR], 0.033)
    setBone(this.limbs.rFore, p[P.REL], p[P.RWR], 0.033)

    setBone(this.foreOutlines.l, p[P.LEL], p[P.LWR], 0.033 + 0.0016)
    setBone(this.foreOutlines.r, p[P.REL], p[P.RWR], 0.033 + 0.0016)
    this.foreOutlines.l.visible = false
    this.foreOutlines.r.visible = false

    // Tirsak yaqinidagi yeng manjeti va bilak tasmasi
    const placeBand = (mesh, fromPt, toPt, t0, t1, rad) => {
      const a = [
        fromPt[0] + (toPt[0] - fromPt[0]) * t0,
        fromPt[1] + (toPt[1] - fromPt[1]) * t0,
        fromPt[2] + (toPt[2] - fromPt[2]) * t0,
      ]
      const b = [
        fromPt[0] + (toPt[0] - fromPt[0]) * t1,
        fromPt[1] + (toPt[1] - fromPt[1]) * t1,
        fromPt[2] + (toPt[2] - fromPt[2]) * t1,
      ]
      setBone(mesh, a, b, rad)
    }
    placeBand(this.sleeveCuffs.l, p[P.LSH], p[P.LEL], 0.88, 1.0, 0.039)
    placeBand(this.sleeveCuffs.r, p[P.RSH], p[P.REL], 0.88, 1.0, 0.039)
    placeBand(this.wristBands.l, p[P.LEL], p[P.LWR], 0.9, 0.965, 0.0255)
    placeBand(this.wristBands.r, p[P.REL], p[P.RWR], 0.9, 0.965, 0.0255)

    // Yelka va tirsak silliq ulagichlari (ortiqcha sharsimon bo'rtmalarsiz!)
    const jointPts = [p[P.LSH], p[P.RSH], p[P.LEL], p[P.REL], p[P.LWR], p[P.RWR]]
    const jointRad = [0.045, 0.045, 0.034, 0.034, 0.022, 0.022]
    jointPts.forEach((pt, i) => {
      this.armJoints[i].position.set(pt[0], pt[1], pt[2])
      this.armJoints[i].scale.setScalar(jointRad[i])
    })

    // Qo'llar
    this._updateHand(this.hands.l, frame.lh)
    this._updateHand(this.hands.r, frame.rh)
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
    this.renderer.setSize(w, h)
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

    const disposedGeos = new Set()
    const disposedMats = new Set()
    this.scene.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry)
        obj.geometry.dispose()
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m)
            m.dispose()
          }
        }
      }
    })
    if (this._bgTexture) this._bgTexture.dispose()
    this.renderer.dispose()
    el.remove()
  }
}
