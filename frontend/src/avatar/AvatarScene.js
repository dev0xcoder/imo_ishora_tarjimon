// Three.js asosidagi 3D inson avatari: qo'llar (21 bo'g'im x 2), barmoqlar, bilaklar, tirsaklar,
// yelkalar, gavda, bo'yin, bosh burilishi va yuz ifodalari (qoshlar, ko'zlar, og'iz).
import * as THREE from 'three'
import { F, HAND_CONNECTIONS, P } from '../lib/landmarks'

const UP = new THREE.Vector3(0, 1, 0)
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()
const tmpDir = new THREE.Vector3()
const tmpMid = new THREE.Vector3()
const tmpQuat = new THREE.Quaternion()

function setBone(mesh, a, b, radius) {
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
  mesh.scale.set(radius, len, radius)
}

export class AvatarScene {
  constructor(container) {
    this.container = container
    this.disposed = false

    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#0f172a')
    this.scene.fog = new THREE.Fog('#0f172a', 4.5, 9)

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20)
    this.camera.position.set(0, 1.33, 1.95)
    this.camera.lookAt(0, 1.26, 0)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    container.appendChild(this.renderer.domElement)

    this._setupLights()
    this._setupBackdrop()
    this._buildCharacter()

    this._onResize = () => this.resize()
    this._ro = new ResizeObserver(this._onResize)
    this._ro.observe(container)
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.15)
    this.scene.add(hemi)

    const key = new THREE.DirectionalLight(0xffffff, 1.45)
    key.position.set(1.4, 2.6, 2.2)
    this.scene.add(key)

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.55)
    fill.position.set(-1.6, 1.6, 1.4)
    this.scene.add(fill)

    const rim = new THREE.DirectionalLight(0x34d399, 0.45)
    rim.position.set(0, 2.1, -1.8)
    this.scene.add(rim)
  }

  _setupBackdrop() {
    const floorGeo = new THREE.CircleGeometry(2.4, 48)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9, metalness: 0.05 })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.72
    this.scene.add(floor)

    const ringGeo = new THREE.RingGeometry(0.46, 0.485, 64)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.722
    this.scene.add(ring)
  }

  _buildCharacter() {
    this.root = new THREE.Group()
    this.scene.add(this.root)

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a6, roughness: 0.55, metalness: 0.02 })
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1d5ef1, roughness: 0.65, metalness: 0.05 })
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0x183db4, roughness: 0.7, metalness: 0.05 })
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 })
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x14be82, roughness: 0.5 })

    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 14)
    const unitSphere = new THREE.SphereGeometry(1, 16, 14)

    // Gavda (torso)
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.32, 10, 20), torsoMat)
    this.torso.scale.set(1.22, 1, 0.72)
    this.root.add(this.torso)

    // Yoqa chizig'i
    this.collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 10, 24), accentMat)
    this.collar.rotation.x = Math.PI / 2
    this.root.add(this.collar)

    // Bo'yin
    this.neck = new THREE.Mesh(unitCyl, skinMat)
    this.root.add(this.neck)

    // Bosh guruhi (yuz ifodalari shu guruh ichida)
    this.headGroup = new THREE.Group()
    this.root.add(this.headGroup)

    const headMesh = new THREE.Mesh(unitSphere, skinMat)
    headMesh.scale.set(0.102, 0.122, 0.108)
    this.headGroup.add(headMesh)

    // Soch
    const hair = new THREE.Mesh(unitSphere, hairMat)
    hair.scale.set(0.107, 0.115, 0.112)
    hair.position.set(0, 0.022, -0.012)
    this.headGroup.add(hair)

    // Quloqlar
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(unitSphere, skinMat)
      ear.scale.set(0.018, 0.03, 0.016)
      ear.position.set(s * 0.102, -0.005, -0.005)
      this.headGroup.add(ear)
    }

    // Ko'zlar va qoshlar
    this.eyes = []
    this.brows = []
    const browGeo = new THREE.BoxGeometry(0.034, 0.007, 0.01)
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(unitSphere, darkMat)
      eye.scale.set(0.012, 0.013, 0.01)
      eye.position.set(s * 0.036, 0.012, 0.098)
      this.headGroup.add(eye)
      this.eyes.push(eye)

      const brow = new THREE.Mesh(browGeo, hairMat)
      brow.position.set(s * 0.036, 0.036, 0.1)
      this.headGroup.add(brow)
      this.brows.push({ mesh: brow, side: s })
    }

    // Burun
    const nose = new THREE.Mesh(unitSphere, skinMat)
    nose.scale.set(0.012, 0.018, 0.016)
    nose.position.set(0, -0.008, 0.108)
    this.headGroup.add(nose)

    // Og'iz
    this.mouth = new THREE.Mesh(unitSphere, mouthMat)
    this.mouth.position.set(0, -0.042, 0.098)
    this.mouth.scale.set(0.026, 0.007, 0.01)
    this.headGroup.add(this.mouth)

    // Qo'l suyaklari (yelka -> tirsak -> bilak)
    this.limbs = {
      lUpper: new THREE.Mesh(unitCyl, sleeveMat),
      rUpper: new THREE.Mesh(unitCyl, sleeveMat),
      lFore: new THREE.Mesh(unitCyl, skinMat),
      rFore: new THREE.Mesh(unitCyl, skinMat),
    }
    Object.values(this.limbs).forEach((m) => this.root.add(m))

    this.armJoints = []
    for (let i = 0; i < 6; i++) {
      const mat = i < 2 ? sleeveMat : skinMat
      const j = new THREE.Mesh(unitSphere, mat)
      this.root.add(j)
      this.armJoints.push(j)
    }

    // Ikki qo'l (21 bo'g'im + 21 suyak + kaft yuzasi)
    this.hands = { l: this._createHand(unitCyl, unitSphere, skinMat), r: this._createHand(unitCyl, unitSphere, skinMat) }
  }

  _createHand(unitCyl, unitSphere, mat) {
    const joints = []
    for (let i = 0; i < 21; i++) {
      const m = new THREE.Mesh(unitSphere, mat)
      this.root.add(m)
      joints.push(m)
    }
    const bones = HAND_CONNECTIONS.map(() => {
      const m = new THREE.Mesh(unitCyl, mat)
      this.root.add(m)
      return m
    })
    // Kaft uchburchaklari - qo'l butun va tabiiy ko'rinishi uchun
    const palmGeo = new THREE.BufferGeometry()
    const palmPos = new Float32Array(4 * 3 * 3)
    palmGeo.setAttribute('position', new THREE.BufferAttribute(palmPos, 3))
    const palmMat = new THREE.MeshStandardMaterial({
      color: 0xeab896, roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide,
    })
    const palm = new THREE.Mesh(palmGeo, palmMat)
    this.root.add(palm)
    return { joints, bones, palm, palmPos }
  }

  _updateHand(hand, pts) {
    if (!pts) return
    for (let i = 0; i < 21; i++) {
      const p = pts[i]
      const r = i === 0 ? 0.019 : i % 4 === 0 ? 0.0085 : i % 4 === 1 ? 0.0115 : 0.0095
      hand.joints[i].position.set(p[0], p[1], p[2])
      hand.joints[i].scale.setScalar(r)
    }
    HAND_CONNECTIONS.forEach(([a, b], idx) => {
      const palmLink = a === 0 || (a === 5 && b === 9) || (a === 9 && b === 13) || (a === 13 && b === 17)
      setBone(hand.bones[idx], pts[a], pts[b], palmLink ? 0.0105 : 0.0082)
    })
    // Kaft yuzasini (0-5-9, 0-9-13, 0-13-17, 0-1-5) yangilash
    const tris = [[0, 5, 9], [0, 9, 13], [0, 13, 17], [0, 1, 5]]
    const arr = hand.palmPos
    let k = 0
    for (const [a, b, c] of tris) {
      for (const idx of [a, b, c]) {
        arr[k++] = pts[idx][0]
        arr[k++] = pts[idx][1]
        arr[k++] = pts[idx][2]
      }
    }
    hand.palm.geometry.attributes.position.needsUpdate = true
    hand.palm.geometry.computeVertexNormals()
  }

  /** Kadrni 3D avatarga qo'llash (pose + lh + rh + face + head). */
  applyFrame(frame, idleTime = 0) {
    if (!frame) return
    const p = frame.pose
    const ls = p[P.LSH]
    const rs = p[P.RSH]
    const shMid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2, (ls[2] + rs[2]) / 2]
    const breath = Math.sin(idleTime * 1.8) * 0.004

    // Gavda
    this.torso.position.set(shMid[0], shMid[1] - 0.23 + breath, shMid[2] - 0.02)
    const shAngle = Math.atan2(ls[2] - rs[2], ls[0] - rs[0])
    this.torso.rotation.set(0, -shAngle * 0.5, (ls[1] - rs[1]) * 0.4)
    this.collar.position.set(shMid[0], shMid[1] + 0.015 + breath, shMid[2] + 0.01)

    // Bosh va bo'yin
    const headPos = [
      p[P.NOSE][0] * 0.45 + shMid[0] * 0.55,
      Math.max(shMid[1] + 0.215, p[P.NOSE][1] * 0.5 + (shMid[1] + 0.23) * 0.5) + breath,
      shMid[2] + 0.02,
    ]
    const neckTop = [headPos[0], headPos[1] - 0.09, headPos[2] - 0.01]
    setBone(this.neck, [shMid[0], shMid[1] + 0.01, shMid[2]], neckTop, 0.044)
    this.headGroup.position.set(headPos[0], headPos[1], headPos[2])

    if (frame.head) {
      const [pitch, yaw, roll] = frame.head
      this.headGroup.rotation.set(
        THREE.MathUtils.clamp(pitch * 0.7, -0.45, 0.45),
        THREE.MathUtils.clamp(-yaw * 0.75, -0.6, 0.6),
        THREE.MathUtils.clamp(-roll * 0.7, -0.4, 0.4),
      )
    } else {
      this.headGroup.rotation.set(0, Math.sin(idleTime * 0.6) * 0.03, 0)
    }

    // Yuz ifodasi (blendshapes)
    const fc = frame.face
    const autoBlink = Math.pow(Math.max(0, Math.sin(idleTime * 0.9)), 48)
    const blinkL = fc ? Math.max(fc[F.eyeBlinkLeft], autoBlink * 0.5) : autoBlink
    const blinkR = fc ? Math.max(fc[F.eyeBlinkRight], autoBlink * 0.5) : autoBlink
    this.eyes[0].scale.y = 0.013 * Math.max(0.12, 1 - blinkR)
    this.eyes[1].scale.y = 0.013 * Math.max(0.12, 1 - blinkL)

    const browUp = fc ? fc[F.browInnerUp] : 0
    const browDownL = fc ? fc[F.browDownLeft] : 0
    const browDownR = fc ? fc[F.browDownRight] : 0
    this.brows.forEach(({ mesh, side }) => {
      const down = side < 0 ? browDownR : browDownL
      mesh.position.y = 0.036 + browUp * 0.012 - down * 0.008
      mesh.rotation.z = side * (browUp * 0.18 - down * 0.22)
    })

    const jaw = fc ? fc[F.jawOpen] : 0
    const smile = fc ? (fc[F.mouthSmileLeft] + fc[F.mouthSmileRight]) * 0.5 : 0.12
    const pucker = fc ? fc[F.mouthPucker] : 0
    this.mouth.scale.set(
      0.024 * (1 + smile * 0.45 - pucker * 0.35),
      0.006 + jaw * 0.022,
      0.01,
    )
    this.mouth.position.y = -0.042 - jaw * 0.006 + smile * 0.003

    // Yelka -> tirsak -> bilak
    setBone(this.limbs.lUpper, p[P.LSH], p[P.LEL], 0.042)
    setBone(this.limbs.rUpper, p[P.RSH], p[P.REL], 0.042)
    setBone(this.limbs.lFore, p[P.LEL], p[P.LWR], 0.032)
    setBone(this.limbs.rFore, p[P.REL], p[P.RWR], 0.032)

    const jointPts = [p[P.LSH], p[P.RSH], p[P.LEL], p[P.REL], p[P.LWR], p[P.RWR]]
    const jointRad = [0.048, 0.048, 0.036, 0.036, 0.025, 0.025]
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
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose()
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
