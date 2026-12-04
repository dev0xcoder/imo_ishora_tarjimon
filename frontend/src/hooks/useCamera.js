import { useCallback, useEffect, useRef, useState } from 'react'

const ERRORS = {
  NotAllowedError: 'Kameraga ruxsat berilmadi. Brauzer manzil qatoridagi kamera belgisini bosib, ruxsat bering.',
  SecurityError: 'Kameraga ruxsat berilmadi (xavfsizlik cheklovi).',
  NotFoundError: 'Kamera topilmadi. Qurilmangizga kamera ulanganini tekshiring.',
  OverconstrainedError: 'Tanlangan kamera mavjud emas. Boshqa kamerani tanlang.',
  NotReadableError: 'Kamera boshqa dastur tomonidan band. Uni yopib, qayta urinib ko‘ring.',
}

/** Kamera oqimini boshqarish (MediaDevices API / WebRTC). */
export function useCamera() {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [status, setStatus] = useState('off') // off | requesting | on | error
  const [error, setError] = useState('')
  const [facing, setFacing] = useState('user')
  const [canSwitch, setCanSwitch] = useState(false)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setStatus('off')
  }, [])

  const start = useCallback(async (facingMode) => {
    const mode = facingMode || facing
    setError('')
    if (!window.isSecureContext) {
      setStatus('error')
      setError('Kamera faqat HTTPS yoki localhost orqali ishlaydi.')
      return false
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error')
      setError('Brauzeringiz kamerani qo‘llab-quvvatlamaydi. Chrome, Edge yoki Safari’ning yangi versiyasidan foydalaning.')
      return false
    }
    setStatus('requesting')
    streamRef.current?.getTracks().forEach((t) => t.stop())
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: mode, width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        await video.play().catch(() => {})
      }
      setFacing(mode)
      setStatus('on')
      const devices = await navigator.mediaDevices.enumerateDevices()
      setCanSwitch(devices.filter((d) => d.kind === 'videoinput').length > 1)
      return true
    } catch (e) {
      setStatus('error')
      setError(ERRORS[e.name] || `Kamerani yoqib bo‘lmadi: ${e.message}`)
      return false
    }
  }, [facing])

  const switchCamera = useCallback(() => {
    const next = facing === 'user' ? 'environment' : 'user'
    return start(next)
  }, [facing, start])

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])

  return { videoRef, status, error, facing, canSwitch, start, stop, switchCamera }
}
