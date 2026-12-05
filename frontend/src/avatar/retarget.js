// Professional 3D inson skeleti (interpreter.glb / VALID-Mixamo rig) uchun
// aniq kvaternion retargeting, 2-suyakli qo'l IK, bilak aylanishi (pronation/supination)
// va 30 ta barmoq suyagi anatomik boshqaruvi.
import * as THREE from 'three'
import { F, P } from '../lib/landmarks'

const FINGER_NAMES = [
  { key: 'index', bone: 'Index' },
  { key: 'middle', bone: 'Middle' },
  { key: 'ring', bone: 'Ring' },
  { key: 'pinky', bone: 'Pinky' },
]

// Vaqtinchalik vektor va kvaternionlar (GC yukini nolga tushirish uchun)
const vA = new THREE.Vector3()
const vB = new THREE.Vector3()
const vC = new THREE.Vector3()
const vD = new THREE.Vector3()
const vS = new THREE.Vector3()
const vW = new THREE.Vector3()
const vE = new THREE.Vector3()
const vUpper = new THREE.Vector3()
const vFore = new THREE.Vector3()
const vPole = new THREE.Vector3()
const vBend = new THREE.Vector3()
const vNatPalm = new THREE.Vector3()
const vTgtPalm = new THREE.Vector3()
const vBlendPalm = new THREE.Vector3()
const vPalmDir = new THREE.Vector3()
const vPalmNorm = new THREE.Vector3()

const qParent = new THREE.Quaternion()
const qTmp1 = new THREE.Quaternion()
const qTmp2 = new THREE.Quaternion()
const qTmp3 = new THREE.Quaternion()
const qTargetWorld = new THREE.Quaternion()
const qArmWorld = new THREE.Quaternion()
const mBasisA = new THREE.Matrix4()
const mBasisB = new THREE.Matrix4()

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const WORLD_FWD = new THREE.Vector3(0, 0, 1)

/**
 * Bind holatidagi (bindAim, bindSide) bazisini maqsad (targetAim, targetSide) bazisiga
 * buradigan dunyo kvaternionini hisoblaydi: Q_target = Q_basisTarget * Q_basisBind^-1 * bindWorldQuat.
 * Ikkala bazis ham o'ng qo'l qoidasiga mos bo'lgani uchun chap/o'ng qo'l chiraliteti 100% saqlanadi.
 */
function aimBoneWorldQuat(outQuat, bindWorldQuat, bindAim, bindSide, targetAim, targetSide) {
  // Bind bazisi (Y = aim, Z = side perp, X = Y x Z)
  vA.copy(bindAim).normalize()
  vC.copy(bindSide).addScaledVector(vA, -bindSide.dot(vA))
  if (vC.lengthSq() < 1e-6) {
    vC.set(0, 0, 1).addScaledVector(vA, -vA.z)
    if (vC.lengthSq() < 1e-6) vC.set(1, 0, 0)
  }
  vC.normalize()
  vB.crossVectors(vA, vC).normalize()
  mBasisA.makeBasis(vB, vA, vC)
  qTmp1.setFromRotationMatrix(mBasisA)

  // Maqsad bazisi (Y' = targetAim, Z' = targetSide perp, X' = Y' x Z')
  vA.copy(targetAim).normalize()
  vC.copy(targetSide).addScaledVector(vA, -targetSide.dot(vA))
  if (vC.lengthSq() < 1e-6) {
    vC.set(0, 0, 1).addScaledVector(vA, -vA.z)
    if (vC.lengthSq() < 1e-6) vC.set(1, 0, 0)
  }
  vC.normalize()
  vB.crossVectors(vA, vC).normalize()
  mBasisB.makeBasis(vB, vA, vC)
  qTmp2.setFromRotationMatrix(mBasisB)

  // Q_deltaWorld = qTargetBasis * qBindBasis^-1
  qTmp1.invert()
  outQuat.copy(qTmp2).multiply(qTmp1).multiply(bindWorldQuat).normalize()
  return outQuat
}

function setBoneWorldQuat(bone, worldQuat) {
  if (!bone || !bone.parent) return
  bone.parent.updateMatrixWorld()
  bone.parent.getWorldQuaternion(qParent)
  bone.quaternion.copy(qParent).invert().multiply(worldQuat).normalize()
  bone.updateMatrixWorld()
}

/** Ikki vektor orasidagi burchakni [0, maxAngle] ichida cheklash (bilak haddan tashqari bukilmasligi uchun). */
function clampDirAngle(outVec, refDir, targetDir, maxRad) {
  const d = THREE.MathUtils.clamp(refDir.dot(targetDir), -1, 1)
  const ang = Math.acos(d)
  if (ang <= maxRad) {
    return outVec.copy(targetDir).normalize()
  }
  vA.crossVectors(refDir, targetDir)
  if (vA.lengthSq() < 1e-6) return outVec.copy(refDir)
  vA.normalize()
  return outVec.copy(refDir).applyAxisAngle(vA, maxRad).normalize()
}

export class HumanoidRetargeter {
  constructor(rootScene) {
    this.root = rootScene
    this.bones = {}
    this.bind = {}
    this.morphMeshes = []
    this.armMeta = { l: null, r: null }

    rootScene.updateMatrixWorld(true)

    rootScene.traverse((obj) => {
      if (obj.isBone) {
        this.bones[obj.name] = obj
      }
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        this.morphMeshes.push(obj)
      }
    })

    // Barcha suyaklarning T-poza (bind) holatini saqlab olamiz
    for (const [name, bone] of Object.entries(this.bones)) {
      const worldPos = new THREE.Vector3()
      const worldQuat = new THREE.Quaternion()
      bone.getWorldPosition(worldPos)
      bone.getWorldQuaternion(worldQuat)
      this.bind[name] = {
        localQuat: bone.quaternion.clone(),
        worldPos,
        worldQuat,
      }
    }

    this.armMeta.l = this._precomputeArm('Left', 'l')
    this.armMeta.r = this._precomputeArm('Right', 'r')
  }

  _precomputeArm(prefix, side) {
    const shName = `${prefix}Shoulder`
    const armName = `${prefix}Arm`
    const foreName = `${prefix}ForeArm`
    const handName = `${prefix}Hand`
    const idx1Name = `${prefix}HandIndex1`
    const mid1Name = `${prefix}HandMiddle1`
    const pnk1Name = `${prefix}HandPinky1`

    const armB = this.bind[armName]
    const foreB = this.bind[foreName]
    const handB = this.bind[handName]
    const idx1B = this.bind[idx1Name]
    const mid1B = this.bind[mid1Name]
    const pnk1B = this.bind[pnk1Name]

    if (!armB || !foreB || !handB || !idx1B || !mid1B || !pnk1B) return null

    const upperLen = armB.worldPos.distanceTo(foreB.worldPos)
    const foreLen = foreB.worldPos.distanceTo(handB.worldPos)

    const armBindAim = foreB.worldPos.clone().sub(armB.worldPos).normalize()
    const foreBindAim = handB.worldPos.clone().sub(foreB.worldPos).normalize()
    const handBindAim = mid1B.worldPos.clone().sub(handB.worldPos).normalize()

    // Bind holatidagi kaft normali (T-pozada pastga [0, -1, 0] — kaftdan tashqariga!)
    const vIdx = idx1B.worldPos.clone().sub(handB.worldPos)
    const vPnk = pnk1B.worldPos.clone().sub(handB.worldPos)
    const handBindPalmNormal = (side === 'r' ? vIdx.clone().cross(vPnk) : vPnk.clone().cross(vIdx)).normalize()

    // Bind holatidagi radial (jimjiloqdan bosh barmoqqa, T-pozada oldinga +Z) yo'nalish
    const radialWorld = idx1B.worldPos.clone().sub(pnk1B.worldPos).normalize()

    // Yelka (clavicle) ko'tarish va oldinga surish lokal o'qlari
    const shB = this.bind[shName]
    let shElevAxisLocal = new THREE.Vector3(0, 0, 1)
    let shProtAxisLocal = new THREE.Vector3(0, 1, 0)
    if (shB) {
      const shDir = armB.worldPos.clone().sub(shB.worldPos).normalize()
      const shInv = shB.worldQuat.clone().invert()
      shElevAxisLocal = shDir.clone().cross(WORLD_UP).normalize().applyQuaternion(shInv).normalize()
      shProtAxisLocal = shDir.clone().cross(WORLD_FWD).normalize().applyQuaternion(shInv).normalize()
    }

    // 4 ta barmoq suyaklarining (1..3) aniq bukilish (flex) va yoyilish (spread) lokal o'qlari
    const fingers = {}
    for (const { key, bone } of FINGER_NAMES) {
      const chain = []
      for (let seg = 1; seg <= 3; seg++) {
        const bName = `${prefix}Hand${bone}${seg}`
        const nextName = `${prefix}Hand${bone}${seg + 1}`
        const bInfo = this.bind[bName]
        const nInfo = this.bind[nextName]
        if (!bInfo || !nInfo) continue
        const boneDirW = nInfo.worldPos.clone().sub(bInfo.worldPos).normalize()
        const invQ = bInfo.worldQuat.clone().invert()
        // Bukilish: boneDir -> handBindPalmNormal
        const flexAxisLocal = boneDirW.clone().cross(handBindPalmNormal).normalize().applyQuaternion(invQ).normalize()
        // Yoyilish: boneDir -> radialWorld (bosh barmoq tomon)
        const spreadAxisLocal = boneDirW.clone().cross(radialWorld).normalize().applyQuaternion(invQ).normalize()
        chain.push({
          bone: this.bones[bName],
          bindLocalQuat: bInfo.localQuat.clone(),
          flexAxisLocal,
          spreadAxisLocal,
        })
      }
      fingers[key] = chain
    }

    // Bosh barmoq (Thumb1..3) aniq anatomik o'qlari
    const thumb = []
    const t1B = this.bind[`${prefix}HandThumb1`]
    const t2B = this.bind[`${prefix}HandThumb2`]
    const t3B = this.bind[`${prefix}HandThumb3`]
    const t4B = this.bind[`${prefix}HandThumb4`]
    if (t1B && t2B && t3B && t4B) {
      const t1DirW = t2B.worldPos.clone().sub(t1B.worldPos).normalize()
      const t1Inv = t1B.worldQuat.clone().invert()
      // Qarshilanish (oppose): bosh barmoqni kaft oldidan jimjiloq/nomsiz tomon burish
      const opposeTargetW = pnk1B.worldPos
        .clone()
        .sub(t1B.worldPos)
        .addScaledVector(handBindPalmNormal, 0.065)
        .normalize()
      const opposeAxisLocal = t1DirW.clone().cross(opposeTargetW).normalize().applyQuaternion(t1Inv).normalize()

      // Ochilish (abduct): bosh barmoqni ko'rsatkich barmoqdan keng uzoqlashtirish (Yaxshi, Besh, Salom)
      const abductTargetW = radialWorld
        .clone()
        .multiplyScalar(0.92)
        .addScaledVector(handBindPalmNormal, -0.35)
        .normalize()
      const abductAxisLocal = t1DirW.clone().cross(abductTargetW).normalize().applyQuaternion(t1Inv).normalize()

      thumb.push({
        bone: this.bones[`${prefix}HandThumb1`],
        bindLocalQuat: t1B.localQuat.clone(),
        opposeAxisLocal,
        abductAxisLocal,
      })

      // Thumb2 (MCP) va Thumb3 (IP) bukilish o'qlari: ko'rsatkich/kaft ichki tomoniga qarab bukiladi
      const pairs = [
        [`${prefix}HandThumb2`, t2B, t3B],
        [`${prefix}HandThumb3`, t3B, t4B],
      ]
      for (const [bName, bInfo, nInfo] of pairs) {
        const dirW = nInfo.worldPos.clone().sub(bInfo.worldPos).normalize()
        const invQ = bInfo.worldQuat.clone().invert()
        const bendTargetW = mid1B.worldPos
          .clone()
          .sub(bInfo.worldPos)
          .addScaledVector(handBindPalmNormal, 0.045)
          .normalize()
        const flexAxisLocal = dirW.clone().cross(bendTargetW).normalize().applyQuaternion(invQ).normalize()
        thumb.push({
          bone: this.bones[bName],
          bindLocalQuat: bInfo.localQuat.clone(),
          flexAxisLocal,
        })
      }
    }

    return {
      prefix,
      side,
      shBone: this.bones[shName],
      armBone: this.bones[armName],
      foreBone: this.bones[foreName],
      handBone: this.bones[handName],
      shBindLocal: shB ? shB.localQuat.clone() : null,
      shElevAxisLocal,
      shProtAxisLocal,
      armBindWorld: armB.worldQuat.clone(),
      foreBindWorld: foreB.worldQuat.clone(),
      handBindWorld: handB.worldQuat.clone(),
      upperLen,
      foreLen,
      armBindAim,
      foreBindAim,
      handBindAim,
      handBindPalmNormal,
      armBindForward: WORLD_FWD.clone(),
      fingers,
      thumb,
    }
  }

  _setMorph(name, value) {
    const v = THREE.MathUtils.clamp(value, 0, 1)
    for (const mesh of this.morphMeshes) {
      const idx = mesh.morphTargetDictionary[name]
      if (idx !== undefined) mesh.morphTargetInfluences[idx] = v
    }
  }

  _applyTorsoAndHead(frame, idleTime) {
    const breath = Math.sin(idleTime * 1.55)
    // Gavda yengil tabiiy nafas olishi va harakatga yumshoq moslashishi
    const spine1 = this.bones.Spine1
    const spine2 = this.bones.Spine2
    if (spine1 && this.bind.Spine1) {
      qTmp1.setFromAxisAngle(new THREE.Vector3(0, 0, 1), breath * 0.006)
      spine1.quaternion.copy(this.bind.Spine1.localQuat).multiply(qTmp1)
    }
    if (spine2 && this.bind.Spine2) {
      // Faol qo'l tomonga juda nozik burilish (tarjimon tabiiy ko'rinishi uchun)
      const activeX =
        (!frame.rhRest ? frame.rhRig.wrist[0] : 0) + (!frame.lhRest ? frame.lhRig.wrist[0] : 0)
      const torsoYaw = THREE.MathUtils.clamp(activeX * 0.14, -0.07, 0.07)
      // Spine2 bind o'qlari: Y = yuqoriga, X = +Z oldinga -> Y atrofida yaw
      qTmp1.setFromAxisAngle(WORLD_UP, torsoYaw)
      qTmp2.copy(this.bind.Spine2.worldQuat)
      qTargetWorld.copy(qTmp1).multiply(qTmp2)
      setBoneWorldQuat(spine2, qTargetWorld)
    }

    // Bo'yin va bosh
    const neck = this.bones.Neck
    const head = this.bones.Head
    let pitch = Math.sin(idleTime * 0.7) * 0.015
    let yaw = Math.sin(idleTime * 0.45) * 0.025
    let roll = 0
    if (frame.head) {
      pitch = THREE.MathUtils.clamp(frame.head[0] * 0.55, -0.28, 0.28)
      yaw = THREE.MathUtils.clamp(-frame.head[1] * 0.65, -0.42, 0.42)
      roll = THREE.MathUtils.clamp(-frame.head[2] * 0.5, -0.24, 0.24)
    }

    if (neck && this.bind.Neck) {
      qTmp1.setFromEuler(new THREE.Euler(pitch * 0.35, yaw * 0.35, roll * 0.35, 'YXZ'))
      qTargetWorld.copy(qTmp1).multiply(this.bind.Neck.worldQuat)
      setBoneWorldQuat(neck, qTargetWorld)
    }
    if (head && this.bind.Head) {
      qTmp1.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
      qTargetWorld.copy(qTmp1).multiply(this.bind.Head.worldQuat)
      setBoneWorldQuat(head, qTargetWorld)
    }

    // Yuz ifodasi (sokin, tabiiy va diqqatni qo'llardan chalg'itmaydigan darajada)
    const fc = frame.face
    const autoBlink = Math.pow(Math.max(0, Math.sin(idleTime * 0.75 + 0.4)), 64)
    const blinkL = fc ? Math.max(fc[F.eyeBlinkLeft] || 0, autoBlink) : autoBlink
    const blinkR = fc ? Math.max(fc[F.eyeBlinkRight] || 0, autoBlink) : autoBlink
    this._setMorph('h_expressions.LeyeClose_h', blinkL * 0.9)
    this._setMorph('h_expressions.ReyeClose_h', blinkR * 0.9)

    const browUp = fc ? (fc[F.browInnerUp] || 0) * 0.65 : 0
    const browDownL = fc ? (fc[F.browDownLeft] || 0) * 0.55 : 0
    const browDownR = fc ? (fc[F.browDownRight] || 0) * 0.55 : 0
    this._setMorph('h_expressions.LbrowUp_h', browUp)
    this._setMorph('h_expressions.RbrowUp_h', browUp)
    this._setMorph('h_expressions.LLbrowUp_h', browUp * 0.7)
    this._setMorph('h_expressions.RRbrowUp_h', browUp * 0.7)
    this._setMorph('h_expressions.LbrowDown_h', browDownL)
    this._setMorph('h_expressions.RbrowDown_h', browDownR)

    const smile = fc ? ((fc[F.mouthSmileLeft] || 0) + (fc[F.mouthSmileRight] || 0)) * 0.35 : 0.12
    const jaw = fc ? (fc[F.jawOpen] || 0) * 0.45 : 0
    this._setMorph('h_expressions.LsmileClose_h', smile)
    this._setMorph('h_expressions.RsmileClose_h', smile)
    this._setMorph('h_expressions.MouthOpen_h', jaw)
  }

  _applyArmAndHand(meta, rig, elbowHintArr, isRest) {
    if (!meta || !rig) return
    const { side } = meta

    // 1) Yelka (clavicle) tabiiy moslashuvi: qo'l ko'tarilganda yelka biroz ko'tariladi, oldinga cho'zilganda oldinga keladi
    if (meta.shBone && meta.shBindLocal) {
      const lift = isRest ? 0 : THREE.MathUtils.clamp((rig.wrist[1] - 1.32) * 0.55, -0.04, 0.18)
      const reachFwd = isRest ? 0.04 : THREE.MathUtils.clamp((rig.wrist[2] - 0.18) * 0.42, 0, 0.16)
      qTmp1.setFromAxisAngle(meta.shElevAxisLocal, lift)
      qTmp2.setFromAxisAngle(meta.shProtAxisLocal, reachFwd)
      meta.shBone.quaternion.copy(meta.shBindLocal).multiply(qTmp1).multiply(qTmp2).normalize()
      meta.shBone.updateMatrixWorld(true)
    }

    // 2) Aniq 2-suyakli IK: haqiqiy GLB yelka nuqtasi va suyak uzunliklari bo'yicha
    meta.armBone.getWorldPosition(vS)
    vW.set(rig.wrist[0], rig.wrist[1], rig.wrist[2])

    const L1 = meta.upperLen
    const L2 = meta.foreLen
    vD.subVectors(vW, vS)
    const rawDist = vD.length()
    const maxReach = L1 + L2 - 0.008
    const minReach = 0.11

    if (rawDist > maxReach) {
      vD.multiplyScalar(maxReach / rawDist)
      vW.copy(vS).add(vD)
    }
    const d = Math.max(minReach, Math.min(maxReach, vD.length()))
    vA.copy(vD).normalize() // S -> W birlik vektor

    const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -0.98, 0.98)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))

    // Tirsak bukilish tekisligi (outward + downward + yozilgan hint)
    const outX = side === 'l' ? 0.56 : -0.56
    if (elbowHintArr && !isRest) {
      vPole.set(
        (elbowHintArr[0] - vS.x) * 0.42 + outX * 0.45,
        (elbowHintArr[1] - vS.y) * 0.35 - 0.62,
        (elbowHintArr[2] - vS.z) * 0.25 + 0.06,
      )
    } else {
      vPole.set(outX, -0.78, 0.08)
    }
    vPole.addScaledVector(vA, -vPole.dot(vA))
    if (vPole.lengthSq() < 1e-5) vPole.set(outX, -0.75, 0.08)
    vPole.normalize()

    vE.copy(vS).addScaledVector(vA, L1 * cosA).addScaledVector(vPole, L1 * sinA)
    // Tirsak kostyum ko'kragiga kirib ketmasligi uchun minimal yon masofa
    if (vE.y > 1.0 && vE.y < 1.46 && Math.abs(vE.x) < 0.19) {
      vE.x = (side === 'l' ? 1 : -1) * 0.195
    }
    vE.z = Math.max(vE.z, -0.025)

    // 3) Yelka suyagi (UpperArm): bindAim -> upperDir, bindForward (+Z) -> tirsak bukilish yo'nalishi!
    vUpper.subVectors(vE, vS).normalize()
    vFore.subVectors(vW, vE).normalize()

    // Tirsakning haqiqiy bukilish yo'nalishi (upperDir ga perpendikulyar foreDir tashkil etuvchisi)
    vBend.copy(vFore).addScaledVector(vUpper, -vFore.dot(vUpper))
    if (vBend.lengthSq() < 1e-4) {
      vBend.set(0, 0, 1).addScaledVector(vUpper, -vUpper.z)
    }
    vBend.normalize()

    aimBoneWorldQuat(qArmWorld, meta.armBindWorld, meta.armBindAim, meta.armBindForward, vUpper, vBend)
    setBoneWorldQuat(meta.armBone, qArmWorld)

    // 4) Bilak suyagi (ForeArm) + pronation/supination aylanishini tabiiy taqsimlash
    // Yelkadan o'tgan nol-burilishli tabiiy kaft yo'nalishini hisoblaymiz:
    qTmp3.setFromUnitVectors(meta.armBindAim, vUpper)
    // Aslida qArmWorld * armBindWorld^-1 = yelka burilishi
    qTmp1.copy(meta.armBindWorld).invert()
    qTmp2.copy(qArmWorld).multiply(qTmp1) // Q_armDeltaWorld
    vNatPalm.copy(meta.handBindPalmNormal).applyQuaternion(qTmp2)
    // upperDir -> foreDir qisqa yoy bilan kaft normalini ko'chiramiz
    qTmp3.setFromUnitVectors(vUpper, vFore)
    vNatPalm.applyQuaternion(qTmp3)
    vNatPalm.addScaledVector(vFore, -vNatPalm.dot(vFore))
    if (vNatPalm.lengthSq() < 1e-5) vNatPalm.set(0, 0, 1)
    vNatPalm.normalize()

    // Maqsad kaft yo'nalishi va normali (bilak bukilish burchagini anatomik <= 68° da cheklaymiz)
    vPalmDir.set(rig.palmDir[0], rig.palmDir[1], rig.palmDir[2]).normalize()
    clampDirAngle(vPalmDir, vFore, vPalmDir, 1.18)

    vPalmNorm.set(rig.palmNormal[0], rig.palmNormal[1], rig.palmNormal[2])
    vPalmNorm.addScaledVector(vPalmDir, -vPalmNorm.dot(vPalmDir))
    if (vPalmNorm.lengthSq() < 1e-5) vPalmNorm.copy(vNatPalm)
    vPalmNorm.normalize()

    // Maqsad kaft normalini bilak (vFore) perpendikulyar tekisligiga tushirib, 65% aylanishni ForeArm'ga beramiz
    // (shunda bilak va yengda "konfet qog'ozi" kabi burilish/siqilish bo'lmaydi!)
    vTgtPalm.copy(vPalmNorm).addScaledVector(vFore, -vPalmNorm.dot(vFore))
    if (vTgtPalm.lengthSq() < 1e-4) {
      vBlendPalm.copy(vNatPalm)
    } else {
      vTgtPalm.normalize()
      const twistCos = THREE.MathUtils.clamp(vNatPalm.dot(vTgtPalm), -1, 1)
      let twistAng = Math.acos(twistCos)
      vC.crossVectors(vNatPalm, vTgtPalm)
      const twistSign = vC.dot(vFore) >= 0 ? 1 : -1
      // Bilak pronatsiya/supinatsiyasini anatomik 100° gacha chegaralab, 68% ulushini ForeArm'ga beramiz
      twistAng = Math.min(twistAng, 1.75) * 0.68
      vBlendPalm.copy(vNatPalm).applyAxisAngle(vFore, twistSign * twistAng).normalize()
    }

    aimBoneWorldQuat(
      qTargetWorld,
      meta.foreBindWorld,
      meta.foreBindAim,
      meta.handBindPalmNormal,
      vFore,
      vBlendPalm,
    )
    setBoneWorldQuat(meta.foreBone, qTargetWorld)

    // 5) Kaft (Hand) aniq 3D orientatsiyasi
    aimBoneWorldQuat(
      qTargetWorld,
      meta.handBindWorld,
      meta.handBindAim,
      meta.handBindPalmNormal,
      vPalmDir,
      vPalmNorm,
    )
    setBoneWorldQuat(meta.handBone, qTargetWorld)

    // 6) 4 ta barmoq (Index, Middle, Ring, Pinky) — har bir bo'g'im anatomik bukiladi
    for (const { key } of FINGER_NAMES) {
      const chain = meta.fingers[key]
      const fState = rig.fingers?.[key]
      if (!chain || !fState) continue
      const curl = THREE.MathUtils.clamp(fState.curl || 0, 0, 1)
      const spread = THREE.MathUtils.clamp(fState.spread || 0, -0.75, 0.85) * (1 - 0.78 * curl)

      // Anatomik bukilish taqsimoti: MCP, PIP, DIP
      const angles = [curl * 1.44, curl * 1.62, curl * 1.05]
      for (let i = 0; i < chain.length; i++) {
        const seg = chain[i]
        qTmp1.setFromAxisAngle(seg.flexAxisLocal, angles[i] || 0)
        if (i === 0 && Math.abs(spread) > 1e-3) {
          qTmp2.setFromAxisAngle(seg.spreadAxisLocal, spread * 0.28)
          seg.bone.quaternion.copy(seg.bindLocalQuat).multiply(qTmp2).multiply(qTmp1).normalize()
        } else {
          seg.bone.quaternion.copy(seg.bindLocalQuat).multiply(qTmp1).normalize()
        }
      }
    }

    // 7) Bosh barmoq (Thumb1..3): ochilish (abduct), kaft ustiga qarshilanish (oppose) va bukilish (curl)
    const th = rig.fingers?.thumb
    if (th && meta.thumb.length >= 3) {
      const tCurl = THREE.MathUtils.clamp(th.curl || 0, 0, 1)
      const tAbduct = THREE.MathUtils.clamp(th.abduct || 0, 0, 1)
      const tOppose = THREE.MathUtils.clamp(th.oppose || 0, 0, 1)

      const t1 = meta.thumb[0]
      qTmp1.setFromAxisAngle(t1.abductAxisLocal, (tAbduct - 0.32) * 0.72)
      qTmp2.setFromAxisAngle(t1.opposeAxisLocal, tOppose * 0.88)
      t1.bone.quaternion.copy(t1.bindLocalQuat).multiply(qTmp2).multiply(qTmp1).normalize()

      const t2 = meta.thumb[1]
      qTmp1.setFromAxisAngle(t2.flexAxisLocal, tCurl * 0.58 + tOppose * 0.2)
      t2.bone.quaternion.copy(t2.bindLocalQuat).multiply(qTmp1).normalize()

      const t3 = meta.thumb[2]
      qTmp1.setFromAxisAngle(t3.flexAxisLocal, tCurl * 0.86)
      t3.bone.quaternion.copy(t3.bindLocalQuat).multiply(qTmp1).normalize()
    }
  }

  applyFrame(frame, idleTime = 0) {
    if (!frame) return
    this._applyTorsoAndHead(frame, idleTime)
    this.root.updateMatrixWorld(true)

    const lHint = frame.pose?.[P.LEL] || null
    const rHint = frame.pose?.[P.REL] || null
    this._applyArmAndHand(this.armMeta.l, frame.lhRig, lHint, !!frame.lhRest)
    this._applyArmAndHand(this.armMeta.r, frame.rhRig, rHint, !!frame.rhRest)
  }
}
