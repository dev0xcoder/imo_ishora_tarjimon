import { Camera, CameraOff, Loader2, RefreshCcw, SwitchCamera, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useCamera } from '../hooks/useCamera'
import { drawLandmarks } from '../lib/drawing'
import { getDetector } from '../lib/mediapipe'

/**
 * Kamera oynasi: video oqimi + MediaPipe orqali real vaqtda landmark aniqlash + overlay.
 * Har bir tahlil qilingan kadr `onFrame(frame)` orqali uzatiladi.
 */
export default function CameraStage({ onFrame, onActiveChange, overlay, statusBadge, className = '', autoLabel = 'Kamerani yoqish' }) {
  const cam = useCamera()
  const canvasRef = useRef(null)
  const [detState, setDetState] = useState('idle') // idle | loading | ready | error
  const [detMsg, setDetMsg] = useState('')
  const [fps, setFps] = useState(0)
  const [showOverlay, setShowOverlay] = useState(true)
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame
  const showOverlayRef = useRef(showOverlay)
  showOverlayRef.current = showOverlay

  const active = cam.status === 'on' && detState === 'ready'

  useEffect(() => {
    onActiveChange?.(active)
  }, [active, onActiveChange])

  const handleStart = async () => {
    const ok = await cam.start()
    if (!ok) return
    if (detState !== 'ready') {
      setDetState('loading')
      try {
        await getDetector(setDetMsg)
        setDetState('ready')
      } catch (e) {
        console.error(e)
        setDetState('error')
        setDetMsg('AI modellarini yuklab bo‘lmadi. Internet aloqasini tekshiring va sahifani yangilang.')
      }
    }
  }

  // Aniqlash sikli
  useEffect(() => {
    if (!active) return undefined
    let raf = 0
    let stopped = false
    let lastVideoTime = -1
    let count = 0
    let fpsT = performance.now()
    const detectorPromise = getDetector()

    detectorPromise.then((det) => {
      const loop = () => {
        if (stopped) return
        const video = cam.videoRef.current
        const canvas = canvasRef.current
        if (video && video.currentTime !== lastVideoTime && video.videoWidth) {
          lastVideoTime = video.currentTime
          const now = performance.now()
          let res = null
          try {
            res = det.detect(video, now)
          } catch (e) {
            console.error('Aniqlash xatosi', e)
          }
          if (res) {
            if (canvas) {
              if (canvas.width !== video.videoWidth) {
                canvas.width = video.videoWidth
                canvas.height = video.videoHeight
              }
              const ctx = canvas.getContext('2d')
              if (showOverlayRef.current) drawLandmarks(ctx, res.raw, canvas.width, canvas.height)
              else ctx.clearRect(0, 0, canvas.width, canvas.height)
            }
            onFrameRef.current?.(res.frame)
            count++
            if (now - fpsT > 1000) {
              setFps(Math.round((count * 1000) / (now - fpsT)))
              count = 0
              fpsT = now
            }
          }
        }
        raf = requestAnimationFrame(loop)
      }
      loop()
    })
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      const c = canvasRef.current
      c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    }
  }, [active, cam.videoRef])

  const mirrored = cam.facing === 'user'

  return (
    <div className={`card overflow-hidden ${className}`}>
      <div className="relative aspect-[4/4.6] min-h-[290px] w-full bg-slate-950 sm:aspect-[4/3]">
        <video
          ref={cam.videoRef}
          className={`absolute inset-0 h-full w-full object-cover ${mirrored ? 'mirror' : ''}`}
          playsInline
          muted
          aria-label="Kamera tasviri"
        />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${mirrored ? 'mirror' : ''}`}
          aria-hidden="true"
        />

        {cam.status !== 'on' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 bg-[radial-gradient(circle_at_20%_15%,rgba(56,139,253,0.34),transparent_52%),radial-gradient(circle_at_85%_85%,rgba(20,190,130,0.26),transparent_52%),linear-gradient(155deg,#0f1c3a_0%,#0b1326_58%,#091020_100%)] p-5 text-center text-white sm:gap-4 sm:p-6">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-white/15 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.38),0_14px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:h-20 sm:w-20">
              {cam.status === 'requesting' ? <Loader2 className="h-7 w-7 animate-spin sm:h-9 sm:w-9" /> : <Video className="h-7 w-7 sm:h-9 sm:w-9" />}
            </div>
            {cam.status === 'error' ? (
              <p role="alert" className="max-w-sm text-sm text-red-200 sm:text-base">{cam.error}</p>
            ) : (
              <p className="max-w-sm text-sm leading-relaxed text-slate-200 sm:text-base">
                {cam.status === 'requesting'
                  ? 'Kameraga ruxsat so‘ralmoqda…'
                  : 'Kamera oldida o‘tiring: qo‘llaringiz, yuzingiz va yelkalaringiz kadrda ko‘rinib tursin.'}
              </p>
            )}
            <button type="button" className="btn-primary btn-lg w-full max-w-xs sm:w-auto" onClick={handleStart} disabled={cam.status === 'requesting'}>
              <Camera className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" /> {cam.status === 'error' ? 'Qayta urinish' : autoLabel}
            </button>
          </div>
        )}

        {cam.status === 'on' && detState === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/70 p-4 text-center text-white" role="status">
            <Loader2 className="h-9 w-9 animate-spin sm:h-10 sm:w-10" aria-hidden="true" />
            <p className="text-sm font-medium sm:text-base">{detMsg || 'AI modellari yuklanmoqda…'}</p>
          </div>
        )}
        {cam.status === 'on' && detState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/80 p-5 text-center text-white sm:p-6" role="alert">
            <p className="text-sm sm:text-base">{detMsg}</p>
            <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
              <RefreshCcw className="h-5 w-5" /> Sahifani yangilash
            </button>
          </div>
        )}

        {active && (
          <>
            <div className="absolute left-2.5 right-2.5 top-2.5 flex flex-wrap items-center gap-1.5 sm:left-3 sm:right-auto sm:top-3 sm:gap-2">
              <span className="glass-dark-pill badge border-white/25 text-white">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" /> Jonli · {fps} FPS
              </span>
              {statusBadge}
            </div>
            {overlay}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-white/60 p-3 sm:p-3.5">
        {cam.status === 'on' ? (
          <button type="button" className="btn-danger flex-1 sm:flex-none" onClick={cam.stop}>
            <CameraOff className="h-5 w-5 shrink-0" aria-hidden="true" /> Kamerani o‘chirish
          </button>
        ) : (
          <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={handleStart} disabled={cam.status === 'requesting'}>
            <Camera className="h-5 w-5 shrink-0" aria-hidden="true" /> {autoLabel}
          </button>
        )}
        <button
          type="button"
          className="btn-secondary flex-1 sm:flex-none"
          onClick={cam.switchCamera}
          disabled={cam.status !== 'on'}
          title="Old / orqa kamerani almashtirish"
        >
          <SwitchCamera className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{cam.facing === 'user' ? 'Orqa kamera' : 'Old kamera'}</span>
        </button>
        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 pt-1 text-sm font-medium text-ink-soft sm:ml-auto sm:w-auto sm:justify-start sm:pt-0">
          <input
            type="checkbox"
            className="h-5 w-5 rounded accent-brand-600"
            checked={showOverlay}
            onChange={(e) => setShowOverlay(e.target.checked)}
          />
          Skeletni ko‘rsatish
        </label>
      </div>
    </div>
  )
}
